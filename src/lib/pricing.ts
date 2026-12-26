import { money } from "./catalogue";
import { durationDiscountPercent, type Fees } from "./fees";
import { agentRate } from "./agents";
// Customer bookings need notice to prepare the car and check documents, and
// last at least a day (a shorter rental is still charged as a full day).
export const MIN_NOTICE_HOURS = 2;
export const MIN_RENTAL_HOURS = 24;
// Staff recording a booking at the office need no notice, but the pickup
// cannot be more than an hour in the past.
export const STAFF_NOTICE_HOURS = -1;
// A one-off exception: until the end of 25 December 2026 (Ghana time) staff
// may record a rental whose pickup was up to 3 days ago, for a car already
// handed over. After that the normal rule applies again by itself.
export const BACKDATE_UNTIL = new Date("2026-12-26T00:00:00Z");
export const staffNoticeHours = (now = new Date()) =>
  now < BACKDATE_UNTIL ? -72 : STAFF_NOTICE_HOURS;
export function bookingWindowIssue(
  pickup: Date,
  returnAt: Date,
  now = new Date(),
  noticeHours = MIN_NOTICE_HOURS,
) {
  if (!(pickup.getTime() >= now.getTime() + noticeHours * 3600000))
    return noticeHours > 0
      ? `Pick-up must be at least ${noticeHours} hours from now.`
      : "The pickup time has already passed.";
  if (!(returnAt.getTime() - pickup.getTime() >= MIN_RENTAL_HOURS * 3600000))
    return `The shortest rental is ${MIN_RENTAL_HOURS} hours. Choose a later return.`;
  return null;
}
// The refundable security deposit is charged per rental day, like the rate.
export function quote(
  pickup: Date,
  returnAt: Date,
  dailyRate: number,
  depositPerDay: number,
) {
  if (
    !Number.isFinite(pickup.getTime()) ||
    !Number.isFinite(returnAt.getTime()) ||
    returnAt <= pickup
  )
    throw new Error("Choose a return time after pickup.");
  const days = Math.ceil((returnAt.getTime() - pickup.getTime()) / 86400000);
  if (days > 90)
    throw new Error("For rentals longer than 90 days, contact our team.");
  return {
    days,
    dailyRate,
    rentalAmount: days * dailyRate,
    depositPerDay,
    deposit: days * depositPerDay,
    total: days * (dailyRate + depositPerDay),
  };
}
export type DriverOption = "SELF_DRIVE" | "BOTH" | "CHAUFFEUR_ONLY";
export type RentalOptions = {
  withDriver: boolean;
  delivery: boolean;
  extraDriver: boolean;
};
export const NO_OPTIONS: RentalOptions = {
  withDriver: false,
  delivery: false,
  extraDriver: false,
};
export type QuoteItem = { kind: string; label: string; amount: number };
export class PricingError extends Error {}

// The full price of a rental: the daily rate for the chosen service, less the
// length-of-rental discount, plus extras and the refundable deposit per day. Every
// quote, booking and receipt uses this one calculation.
export function priceRental(
  pickup: Date,
  returnAt: Date,
  car: {
    dailyRate: number;
    deposit: number;
    driverOption: string;
    withDriverRate: number | null;
  },
  options: RentalOptions,
  fees: Fees,
  // An agent partner's discount: it lowers the daily rate and the deposit by
  // the same share, and replaces the length-of-rental discount.
  agentPercent?: number | null,
) {
  if (car.driverOption === "CHAUFFEUR_ONLY" && !options.withDriver)
    throw new PricingError("This car is only available with an ANLIMA driver.");
  if (
    options.withDriver &&
    (car.driverOption === "SELF_DRIVE" || !car.withDriverRate)
  )
    throw new PricingError("This car is available for self-drive only.");
  if (options.withDriver && options.extraDriver)
    throw new PricingError(
      "An additional driver is only needed for self-drive rentals.",
    );
  const publicRate = options.withDriver ? car.withDriverRate! : car.dailyRate;
  const rate = agentPercent ? agentRate(publicRate, agentPercent) : publicRate;
  const depositPerDay = agentPercent
    ? agentRate(car.deposit, agentPercent)
    : car.deposit;
  const base = quote(pickup, returnAt, rate, depositPerDay);
  const percent = agentPercent ? 0 : durationDiscountPercent(fees, base.days);
  const durationDiscount = Math.round((base.rentalAmount * percent) / 100);
  const items: QuoteItem[] = [
    {
      kind: "RENTAL",
      label: `${base.days} day${base.days === 1 ? "" : "s"} × ${money(rate)}${options.withDriver ? " with driver" : ""}${agentPercent ? " · agent rate" : ""}`,
      amount: base.rentalAmount,
    },
  ];
  if (durationDiscount) {
    const tier =
      base.days >= 30 ? 30 : base.days >= 14 ? 14 : base.days >= 7 ? 7 : 3;
    items.push({
      kind: "DURATION_DISCOUNT",
      label: `${percent}% off rentals of ${tier}+ days`,
      amount: -durationDiscount,
    });
  }
  if (options.delivery)
    items.push({
      kind: "DELIVERY",
      label: "Delivery and collection",
      amount: fees.deliveryFee,
    });
  if (options.extraDriver)
    items.push({
      kind: "EXTRA_DRIVER",
      label: "Additional authorised driver",
      amount: fees.extraDriverFee,
    });
  const extrasAmount =
    (options.delivery ? fees.deliveryFee : 0) +
    (options.extraDriver ? fees.extraDriverFee : 0);
  items.push({
    kind: "DEPOSIT",
    label: `Refundable security deposit (${base.days} day${base.days === 1 ? "" : "s"} × ${money(depositPerDay)})`,
    amount: base.deposit,
  });
  return {
    ...base,
    withDriver: options.withDriver,
    durationPercent: percent,
    durationDiscount,
    extrasAmount,
    items,
    total: base.rentalAmount - durationDiscount + extrasAmount + base.deposit,
  };
}
// The first taken period that a chosen pickup and return would overlap.
export function clashWith(
  busy: { start: string; end: string }[],
  pickup: Date,
  returnAt: Date,
) {
  return (
    busy.find(
      (r) => pickup < new Date(r.end) && returnAt > new Date(r.start),
    ) ?? null
  );
}
const ghanaTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Africa/Accra",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export const busyPeriod = (r: { start: string; end: string }) =>
  `${ghanaTime(r.start)} to ${ghanaTime(r.end)}`;
export const clashMessage = (r: { start: string; end: string }) =>
  `This car is already booked from ${busyPeriod(r)} (Ghana time). Choose dates outside that time, or another car.`;
export const blockingWhere = (now: Date) => ({
  OR: [
    { status: { in: ["CONFIRMED", "CHECKED_OUT"] } },
    { status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } },
  ],
});
export const overlaps = (pickup: Date, returnAt: Date) => ({
  pickup: { lt: returnAt },
  returnAt: { gt: pickup },
});
