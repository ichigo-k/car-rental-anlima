import { NextResponse } from "next/server";
import { RENTAL_TERMS_VERSION } from "@/lib/terms";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { session } from "@/lib/auth";
import {
  blockingWhere,
  bookingWindowIssue,
  overlaps,
  priceRental,
  PricingError,
} from "@/lib/pricing";
import { getFees } from "@/lib/fees";
import {
  reservationInput,
  licenceValidThrough,
  RESERVATION_HOLD_MINUTES,
} from "@/lib/reservation";
import { encryptIdentity } from "@/lib/identity";
import {
  documentSummary,
  documentsReady,
  DOCUMENTS_NEEDED,
} from "@/lib/documents";
import { promotionQuote, CouponError, NO_OFFER } from "@/lib/promotions";
import {
  AGENT_TERMS_NEEDED,
  AGENT_TERMS_VERSION,
  agentState,
} from "@/lib/agents";
import { queueBookingMessages, deliverSoon } from "@/lib/notify";
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin
  )
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  let current;
  try {
    current = await session();
  } catch {
    return NextResponse.json(
      { error: "Your account could not be checked. Please try again." },
      { status: 503 },
    );
  }
  if (!current)
    return NextResponse.json(
      { error: "Sign in to reserve your vehicle." },
      { status: 401 },
    );
  // Customers confirm their email and mobile number before booking; the
  // booking uses the confirmed number, not the one typed into the form.
  const contact = await db.user.findUnique({
    where: { id: current.user.id },
    select: {
      emailVerified: true,
      phoneNumber: true,
      phoneNumberVerified: true,
      agentPercent: true,
      agentTermsVersion: true,
      agentTermsAcceptedAt: true,
    },
  });
  if (
    !contact?.emailVerified ||
    !contact.phoneNumberVerified ||
    !contact.phoneNumber
  )
    return NextResponse.json(
      {
        error: "Confirm your email address and mobile number before booking.",
        code: "VERIFY_REQUIRED",
      },
      { status: 403 },
    );
  const confirmedPhone = contact.phoneNumber;
  const agent = agentState(contact);
  if (agent === "TERMS")
    return NextResponse.json(
      { error: AGENT_TERMS_NEEDED, code: "AGENT_TERMS" },
      { status: 403 },
    );
  const agentPercent = agent === "ACTIVE" ? contact.agentPercent : null;
  const parsed = reservationInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 },
    );
  const v = parsed.data,
    pickup = new Date(v.pickup),
    returnAt = new Date(v.returnAt);
  if (v.customerEmail.toLowerCase() !== current.user.email.toLowerCase())
    return NextResponse.json(
      { error: "Use the email address on your signed-in account." },
      { status: 400 },
    );
  const windowIssue = bookingWindowIssue(pickup, returnAt);
  if (windowIssue)
    return NextResponse.json({ error: windowIssue }, { status: 400 });
  if (
    !v.withDriver &&
    !documentsReady(
      documentSummary(
        await db.customerDocument.findMany({
          where: { userId: current.user.id },
          select: { kind: true, status: true },
        }),
      ),
    )
  )
    return NextResponse.json({ error: DOCUMENTS_NEEDED }, { status: 400 });
  if (!v.withDriver && !licenceValidThrough(v.licenceExpiry!, returnAt))
    return NextResponse.json(
      {
        error: "Your licence must remain valid for the whole rental.",
      },
      { status: 400 },
    );
  try {
    const booking = await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${v.vehicleId} FOR UPDATE`;
        const car = await tx.vehicle.findUniqueOrThrow({
          where: { id: v.vehicleId },
        });
        if (!car.pickupPoints.includes(v.location))
          throw new Error(
            "Choose one of the configured pickup points for this vehicle.",
          );
        if (
          car.status !== "AVAILABLE" ||
          (await tx.booking.findFirst({
            where: {
              vehicleId: car.id,
              ...overlaps(pickup, returnAt),
              ...blockingWhere(new Date()),
            },
          })) ||
          (await tx.vehicleBlock.findFirst({
            where: {
              vehicleId: car.id,
              start: { lt: returnAt },
              end: { gt: pickup },
            },
          }))
        )
          throw new Error(
            "This vehicle is unavailable for those dates. Choose another vehicle or interval.",
          );
        const pricing = priceRental(
          pickup,
          returnAt,
          car,
          v,
          await getFees(tx),
          agentPercent,
        );
        if (agentPercent && v.couponCode)
          throw new CouponError("Coupons do not apply to your agent rate.");
        // Promotions apply to the rental after the length-of-rental discount.
        // Agents pay their own rate instead.
        const offer = agentPercent
          ? NO_OFFER
          : await promotionQuote(
              tx,
              car.id,
              pricing.rentalAmount - pricing.durationDiscount,
              v.couponCode,
              new Date(),
              true,
            );
        const total = pricing.total - offer.discountAmount;
        if (v.expectedTotal !== undefined && v.expectedTotal !== total)
          throw new CouponError(
            "The price or offer changed. Review the updated quote and try again.",
          );
        const created = await tx.booking.create({
          data: {
            reference: `AN-${randomBytes(6).toString("hex").toUpperCase()}`,
            userId: current.user.id,
            vehicleId: car.id,
            pickup,
            returnAt,
            location: v.location,
            phone: confirmedPhone,
            customerName: v.customerName,
            customerEmail: current.user.email,
            ghanaCardEncrypted: encryptIdentity(v.ghanaCardNumber),
            ghanaCardLast4: v.ghanaCardNumber.replaceAll("-", "").slice(-4),
            licenceNumber: v.withDriver ? null : v.licenceNumber,
            licenceExpiry: v.withDriver ? null : new Date(v.licenceExpiry!),
            deliveryAddress: v.delivery ? v.deliveryAddress : null,
            extraDriverName: v.extraDriver ? v.extraDriverName : null,
            extraDriverLicence: v.extraDriver ? v.extraDriverLicence : null,
            days: pricing.days,
            dailyRate: pricing.dailyRate,
            rentalAmount: pricing.rentalAmount,
            deposit: pricing.deposit,
            withDriver: pricing.withDriver,
            durationDiscount: pricing.durationDiscount,
            extrasAmount: pricing.extrasAmount,
            ...offer,
            total,
            items: {
              create: [
                ...pricing.items,
                ...(offer.discountAmount
                  ? [
                      {
                        kind: "PROMOTION",
                        label: offer.promotionName ?? "Offer",
                        amount: -offer.discountAmount,
                      },
                    ]
                  : []),
              ],
            },
            agentPercent,
            paymentMethod: v.paymentMethod,
            termsVersion: agentPercent
              ? `${RENTAL_TERMS_VERSION}+agent-${AGENT_TERMS_VERSION}`
              : RENTAL_TERMS_VERSION,
            termsAcceptedAt: new Date(),
            holdExpiresAt:
              v.paymentMethod === "CASH_ON_PICKUP"
                ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days for cash bookings
                : new Date(Date.now() + RESERVATION_HOLD_MINUTES * 60000),
          },
        });
        await tx.auditEvent.create({
          data: {
            actorId: current.user.id,
            action: "BOOKING_CREATED",
            entityId: created.id,
            detail: `${v.paymentMethod === "CASH_ON_PICKUP" ? "Cash on pickup" : "Online payment"}; rental terms ${RENTAL_TERMS_VERSION} accepted`,
          },
        });
        return created;
      },
      { maxWait: 15000, timeout: 30000 },
    );

    // Send notification for cash-on-pickup bookings
    if (v.paymentMethod === "CASH_ON_PICKUP") {
      await queueBookingMessages(db, booking.id, "CASH_BOOKING_REQUEST", [
        "operations",
      ]);
      deliverSoon();
    }

    return NextResponse.json({
      reference: booking.reference,
      holdExpiresAt: booking.holdExpiresAt,
      paymentMethod: v.paymentMethod,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof CouponError ||
          error instanceof PricingError ||
          (error instanceof Error &&
            /^(This vehicle is unavailable|Choose one of|Choose a return time|For rentals longer|Identity storage)/.test(
              error.message,
            ))
            ? error.message
            : "Could not reserve this vehicle. Please try again.",
      },
      { status: 409 },
    );
  }
}
