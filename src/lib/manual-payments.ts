import { z } from "zod";

// Payments taken by staff instead of through Paystack or Flutterwave. They
// are stored with provider MANUAL and count as verified straight away.
export const PAYMENT_METHODS = {
  CASH: "Cash",
  MOBILE_MONEY: "Mobile money (sent directly)",
  BANK_TRANSFER: "Bank transfer",
  CARD_POS: "Card at the office",
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;
export const methodLabel = (method: string | null) =>
  PAYMENT_METHODS[method as PaymentMethod] ?? "Recorded by staff";
// How a payment was made, for staff screens.
export const providerLabel = (provider: string, method?: string | null) =>
  provider === "MANUAL"
    ? `${methodLabel(method ?? null)} · recorded by staff`
    : provider === "HUBTEL"
      ? "Hubtel"
      : provider === "FLUTTERWAVE"
        ? "Flutterwave"
        : "Paystack";

// Refunds that staff make themselves and then record: cash and other
// payments staff took, and Hubtel payments (refunded from the Hubtel
// dashboard; Hubtel's checkout has no refund API).
export const refundedByStaff = (provider: string) =>
  provider === "MANUAL" || provider === "HUBTEL";

export const manualPaymentInput = z.object({
  method: z.enum(Object.keys(PAYMENT_METHODS) as [PaymentMethod]),
  amount: z
    .number()
    .int()
    .min(100, "Enter the amount paid (at least GH₵1).")
    .max(100000000),
  note: z.string().trim().max(300).optional(),
});
// Money received on a booking so far: verified payments less refunds that
// were sent or are on their way.
export function amountPaid(
  payments: {
    status: string;
    amount: number;
    refunds?: { amount: number; status: string }[];
  }[],
) {
  return payments
    .filter((p) => ["SUCCESS", "SUCCESS_REVIEW"].includes(p.status))
    .reduce(
      (sum, p) =>
        sum +
        p.amount -
        (p.refunds ?? [])
          .filter((r) => r.status !== "FAILED")
          .reduce((s, r) => s + r.amount, 0),
      0,
    );
}
