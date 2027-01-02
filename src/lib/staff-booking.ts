import { randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { getFees } from "./fees";
import {
  blockingWhere,
  bookingWindowIssue,
  overlaps,
  priceRental,
  staffNoticeHours,
} from "./pricing";
import { smsNumber } from "./phone";
import { AGENT_TERMS_VERSION, agentState } from "./agents";
import { amountPaid, manualPaymentInput } from "./manual-payments";
import { deliverSoon, queueBookingMessages } from "./notify";
import { isStaffRole } from "./auth-redirect";
import { sendCustomerInvite, awaitingSetup } from "./staff-invite";

type Tx = Prisma.TransactionClient;
export class StaffBookingError extends Error {}

export const staffBookingInput = z.object({
  email: z.email("Enter the customer's email address.").trim().max(254),
  name: z.string().trim().min(2, "Enter the customer's full name.").max(120),
  phone: z.string().trim().max(25),
  vehicleId: z.string().min(1).max(128),
  pickup: z.iso.datetime(),
  returnAt: z.iso.datetime(),
  location: z.string().min(1, "Choose a pickup point.").max(200),
  withDriver: z.boolean().default(false),
  payment: manualPaymentInput,
});
export type StaffBookingInput = z.infer<typeof staffBookingInput>;

const AGENT_TERMS_PENDING =
  "This customer is an agent partner who has not accepted the agent terms yet. They must accept them on their dashboard first, or remove their agent status.";

async function customerFor(tx: Tx, email: string) {
  const user = await tx.user.findUnique({
    where: { email: email.toLowerCase() },
    include: { accounts: { select: { providerId: true } } },
  });
  if (user && isStaffRole(user.role))
    throw new StaffBookingError(
      "That email belongs to a staff account. Use the customer's own email.",
    );
  return user;
}

// The price for this customer: their agent rate if they are an active agent,
// otherwise the public price with the length-of-rental discount. Offers and
// coupons do not apply to bookings recorded by staff.
async function priceFor(
  tx: Tx,
  user: Awaited<ReturnType<typeof customerFor>>,
  input: Pick<
    StaffBookingInput,
    "vehicleId" | "pickup" | "returnAt" | "withDriver"
  >,
) {
  const state = user ? agentState(user) : "NONE";
  if (state === "TERMS") throw new StaffBookingError(AGENT_TERMS_PENDING);
  const agentPercent = state === "ACTIVE" ? user!.agentPercent : null;
  const car = await tx.vehicle.findUnique({ where: { id: input.vehicleId } });
  if (!car) throw new StaffBookingError("Choose a car.");
  const pickup = new Date(input.pickup),
    returnAt = new Date(input.returnAt);
  const issue = bookingWindowIssue(
    pickup,
    returnAt,
    new Date(),
    staffNoticeHours(),
  );
  if (issue) throw new StaffBookingError(issue);
  try {
    const pricing = priceRental(
      pickup,
      returnAt,
      car,
      { withDriver: input.withDriver, delivery: false, extraDriver: false },
      await getFees(tx),
      agentPercent,
    );
    return { car, pickup, returnAt, pricing, agentPercent };
  } catch (e) {
    throw new StaffBookingError((e as Error).message);
  }
}

// The price staff see before confirming.
export async function staffQuote(
  input: Pick<
    StaffBookingInput,
    "vehicleId" | "pickup" | "returnAt" | "withDriver"
  > & { email?: string },
) {
  const email = z.email().safeParse(input.email);
  const user = email.success ? await customerFor(db, email.data) : null;
  const { pricing, agentPercent } = await priceFor(db, user, input);
  return {
    items: pricing.items,
    total: pricing.total,
    deposit: pricing.deposit,
    agentPercent,
    existingCustomer: user ? { name: user.name } : null,
  };
}

async function carConflict(
  tx: Tx,
  car: { id: string; status: string },
  pickup: Date,
  returnAt: Date,
  ignoreBookingId?: string,
) {
  if (car.status !== "AVAILABLE")
    return "This car is not available (maintenance or inactive).";
  const [booking, block] = await Promise.all([
    tx.booking.findFirst({
      where: {
        vehicleId: car.id,
        ...(ignoreBookingId ? { id: { not: ignoreBookingId } } : {}),
        ...overlaps(pickup, returnAt),
        ...blockingWhere(new Date()),
      },
      select: { reference: true },
    }),
    tx.vehicleBlock.findFirst({
      where: {
        vehicleId: car.id,
        start: { lt: returnAt },
        end: { gt: pickup },
      },
      select: { reason: true },
    }),
  ]);
  if (booking)
    return `This car is already booked for those dates (${booking.reference}).`;
  if (block) return `This car is blocked for those dates (${block.reason}).`;
  return null;
}

const manualReference = () =>
  `MAN-${randomBytes(6).toString("hex").toUpperCase()}`;

// Books a car for a customer who paid staff directly. A new customer gets an
// account with the email and phone staff entered, and an email link to choose
// a password. The booking is confirmed at once and the usual confirmation and
// reminders go to the customer.
export async function recordStaffBooking(
  input: StaffBookingInput,
  staffId: string,
) {
  const phone = smsNumber(input.phone);
  if (!phone)
    throw new StaffBookingError(
      "Enter a valid phone number, such as 024 123 4567.",
    );
  const result = await db.$transaction(
    async (tx) => {
      let user = await customerFor(tx, input.email);
      let created = false;
      if (!user) {
        const taken = await tx.user.findUnique({
          where: { phoneNumber: phone },
          select: { id: true },
        });
        user = await tx.user.create({
          data: {
            id: randomUUID(),
            email: input.email.toLowerCase(),
            name: input.name,
            // Staff took these details from the customer in person.
            emailVerified: true,
            phoneNumber: taken ? null : phone,
            phoneNumberVerified: !taken,
            role: "CUSTOMER",
          },
          include: { accounts: { select: { providerId: true } } },
        });
        created = true;
      }
      await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${input.vehicleId} FOR UPDATE`;
      const { car, pickup, returnAt, pricing, agentPercent } = await priceFor(
        tx,
        user,
        input,
      );
      if (!car.pickupPoints.includes(input.location))
        throw new StaffBookingError(
          "Choose one of the pickup points for this car.",
        );
      const conflict = await carConflict(tx, car, pickup, returnAt);
      if (conflict) throw new StaffBookingError(conflict);
      if (input.payment.amount > pricing.total)
        throw new StaffBookingError(
          "The amount paid is more than the booking total.",
        );
      const now = new Date();
      const booking = await tx.booking.create({
        data: {
          reference: `AN-${randomBytes(6).toString("hex").toUpperCase()}`,
          userId: user.id,
          vehicleId: car.id,
          pickup,
          returnAt,
          location: input.location,
          phone,
          customerName: input.name,
          customerEmail: user.email,
          status: "CONFIRMED",
          days: pricing.days,
          dailyRate: pricing.dailyRate,
          rentalAmount: pricing.rentalAmount,
          deposit: pricing.deposit,
          withDriver: pricing.withDriver,
          durationDiscount: pricing.durationDiscount,
          extrasAmount: pricing.extrasAmount,
          total: pricing.total,
          agentPercent,
          createdBy: staffId,
          items: { create: pricing.items },
          // The customer accepts the rental terms in person, with staff.
          termsVersion: agentPercent
            ? `staff-recorded+agent-${AGENT_TERMS_VERSION}`
            : "staff-recorded",
          termsAcceptedAt: now,
          holdExpiresAt: now,
        },
      });
      const payment = await tx.payment.create({
        data: {
          reference: manualReference(),
          bookingId: booking.id,
          amount: input.payment.amount,
          status: "SUCCESS",
          provider: "MANUAL",
          method: input.payment.method,
          note: input.payment.note || null,
          recordedBy: staffId,
          verifiedAt: now,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: staffId,
          action: "BOOKING_RECORDED",
          entityId: booking.id,
          detail: `${booking.reference} for ${user.email}${created ? " (new account)" : ""}${agentPercent ? `, agent rate ${agentPercent}%` : ""}`,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: staffId,
          action: "PAYMENT_RECORDED",
          entityId: booking.id,
          detail: `${payment.reference}: ${input.payment.amount} by ${input.payment.method}${input.payment.note ? `; ${input.payment.note}` : ""}`,
        },
      });
      await queueBookingMessages(tx, booking.id, "BOOKING_CONFIRMED");
      return {
        booking,
        user,
        invite: created || awaitingSetup(user.accounts),
      };
    },
    { maxWait: 15000, timeout: 30000 },
  );
  deliverSoon();
  if (result.invite)
    await sendCustomerInvite(result.user, result.booking.reference);
  const documents = await db.customerDocument.findMany({
    where: { userId: result.user.id },
    select: { id: true, kind: true, status: true },
  });
  return {
    reference: result.booking.reference,
    invited: result.invite,
    userId: result.user.id,
    documents: Object.fromEntries(
      documents.map((d) => [d.kind, { id: d.id, status: d.status }]),
    ),
  };
}

// Records cash or another direct payment on an existing booking. An unpaid
// booking is confirmed if the car is still free; a confirmed or active rental
// just shows the extra money paid.
export async function recordManualPayment(
  bookingId: string,
  payment: z.infer<typeof manualPaymentInput>,
  staffId: string,
) {
  const result = await db.$transaction(
    async (tx) => {
      const b = await tx.booking.findUnique({
        where: { id: bookingId },
        select: { vehicleId: true, paymentMethod: true },
      });
      if (!b) throw new StaffBookingError("Booking not found.");
      await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${b.vehicleId} FOR UPDATE`;
      const booking = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: { vehicle: true, payments: { include: { refunds: true } } },
      });
      if (
        !["PENDING_PAYMENT", "CONFIRMED", "CHECKED_OUT", "RETURNED"].includes(
          booking.status,
        )
      )
        throw new StaffBookingError(
          "Payments can only be recorded on unpaid, confirmed or active bookings.",
        );
      const left = booking.total - amountPaid(booking.payments);
      if (left <= 0)
        throw new StaffBookingError("This booking is already fully paid.");
      if (payment.amount > left)
        throw new StaffBookingError(
          "The amount is more than what is still owed on this booking.",
        );
      const confirm = booking.status === "PENDING_PAYMENT";
      if (confirm) {
        const conflict = await carConflict(
          tx,
          booking.vehicle,
          booking.pickup,
          booking.returnAt,
          booking.id,
        );
        if (conflict)
          throw new StaffBookingError(
            `${conflict} Change the booking's car or dates first.`,
          );
      }
      const now = new Date();
      const created = await tx.payment.create({
        data: {
          reference: manualReference(),
          bookingId: booking.id,
          amount: payment.amount,
          status: "SUCCESS",
          provider: "MANUAL",
          method: payment.method,
          note: payment.note || null,
          recordedBy: staffId,
          verifiedAt: now,
        },
      });
      if (confirm) {
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: "CONFIRMED" },
        });
        // For cash-on-pickup bookings, send a specific confirmation message
        if (booking.paymentMethod === "CASH_ON_PICKUP") {
          await queueBookingMessages(tx, booking.id, "BOOKING_CONFIRMED", [
            "customer",
          ]);
        } else {
          await queueBookingMessages(tx, booking.id, "BOOKING_CONFIRMED");
        }
      }
      await tx.auditEvent.create({
        data: {
          actorId: staffId,
          action: "PAYMENT_RECORDED",
          entityId: booking.id,
          detail: `${created.reference}: ${payment.amount} by ${payment.method}${payment.note ? `; ${payment.note}` : ""}${confirm ? "; booking confirmed" : ""}${booking.paymentMethod === "CASH_ON_PICKUP" ? " (cash on pickup)" : ""}`,
        },
      });
      return { confirmed: confirm };
    },
    { maxWait: 15000, timeout: 30000 },
  );
  deliverSoon();
  return result;
}
