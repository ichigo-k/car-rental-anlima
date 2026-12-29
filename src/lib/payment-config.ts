import type { PaymentOption, PaymentProvider } from "./payment-options";
import { hubtelSettings } from "./hubtel";

// Customers pay through Hubtel only, for now. Paystack and Flutterwave stay
// in the code so payments already taken through them can still be checked
// and refunded, but they are not offered at checkout.
export const OFFERED_PROVIDERS: PaymentProvider[] = ["HUBTEL"];
export function paymentOptions(): PaymentOption[] {
  const all: PaymentOption[] = [
    { id: "HUBTEL", name: "Hubtel", enabled: !!hubtelSettings() },
    {
      id: "PAYSTACK",
      name: "Paystack",
      enabled: !!process.env.PAYSTACK_SECRET_KEY,
    },
    {
      id: "FLUTTERWAVE",
      name: "Flutterwave",
      enabled:
        !!process.env.FLUTTERWAVE_SECRET_KEY &&
        !!process.env.FLUTTERWAVE_WEBHOOK_SECRET,
    },
  ];
  return all.filter((p) => OFFERED_PROVIDERS.includes(p.id));
}
export function providerKey(provider: "PAYSTACK" | "FLUTTERWAVE") {
  const key =
    provider === "PAYSTACK"
      ? process.env.PAYSTACK_SECRET_KEY
      : process.env.FLUTTERWAVE_SECRET_KEY;
  if (!key)
    throw new Error(
      `${provider === "PAYSTACK" ? "Paystack" : "Flutterwave"} is not configured yet. No payment has been taken.`,
    );
  return key;
}
