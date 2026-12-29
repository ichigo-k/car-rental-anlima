import { db } from "./db";
import { ghsToPesewas, pesewasToGhs } from "./payment-options";
import { recordVerifiedPayment } from "./payment-verification";

// Hubtel Online Checkout. The customer pays on Hubtel's page (Mobile Money
// or card); the booking is confirmed only after Hubtel's transaction status
// service says the payment is "Paid" for the full amount. Hubtel's callback
// is not signed, so it is only a prompt to ask the status service.
//
// Settings (from the Hubtel merchant dashboard, Developer/API keys):
//   HUBTEL_CLIENT_ID, HUBTEL_CLIENT_SECRET  API ID and API key (Basic auth)
//   HUBTEL_MERCHANT_ACCOUNT                 merchant account (POS sales) number
// The status service only answers from IP addresses Hubtel has allowed, so
// the server's IP must be registered with Hubtel.
const INITIATE_URL = "https://payproxyapi.hubtel.com/items/initiate";
const STATUS_URL = "https://api-txnstatus.hubtel.com/transactions";

export function hubtelSettings() {
  const clientId = process.env.HUBTEL_CLIENT_ID;
  const clientSecret = process.env.HUBTEL_CLIENT_SECRET;
  const account = process.env.HUBTEL_MERCHANT_ACCOUNT;
  if (!clientId || !clientSecret || !account) return null;
  return {
    auth: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    account,
  };
}
const settings = () => {
  const s = hubtelSettings();
  if (!s)
    throw new Error("Hubtel is not configured yet. No payment has been taken.");
  return s;
};

// Hubtel limits its client reference to 32 characters.
export const HUBTEL_REFERENCE = /^[A-Za-z0-9-]{1,32}$/;

// The checkout link Hubtel returns: only Hubtel's own https pages.
export function hubtelCheckoutUrl(value: unknown) {
  if (typeof value !== "string") throw new Error("Invalid checkout link.");
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    !(url.hostname === "hubtel.com" || url.hostname.endsWith(".hubtel.com")) ||
    url.username ||
    url.password ||
    url.port
  )
    throw new Error("Invalid checkout link.");
  return url.toString();
}

export function hubtelCheckoutBody(input: {
  reference: string;
  amount: number;
  bookingReference: string;
  base: string;
  account: string;
  name: string;
  email: string;
  phone: string | null;
}) {
  if (!HUBTEL_REFERENCE.test(input.reference))
    throw new Error("Invalid payment reference.");
  const back = (outcome: string) =>
    `${input.base}/api/payments/hubtel/return?reference=${encodeURIComponent(input.reference)}${outcome}`;
  return {
    totalAmount: Number(pesewasToGhs(input.amount)),
    description: `ANLIMA Car Rental booking ${input.bookingReference}`,
    callbackUrl: `${input.base}/api/webhooks/hubtel`,
    returnUrl: back(""),
    cancellationUrl: back("&cancelled=1"),
    merchantAccountNumber: input.account,
    clientReference: input.reference,
    payeeName: input.name,
    payeeEmail: input.email,
    ...(input.phone ? { payeeMobileNumber: input.phone } : {}),
  };
}

export async function startHubtelCheckout(
  input: Omit<Parameters<typeof hubtelCheckoutBody>[0], "account">,
) {
  const { auth, account } = settings();
  const response = await fetch(INITIATE_URL, {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(hubtelCheckoutBody({ ...input, account })),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (
    !response.ok ||
    result?.responseCode !== "0000" ||
    String(result?.status ?? "").toLowerCase() !== "success"
  )
    throw new Error("Checkout unavailable");
  return hubtelCheckoutUrl(result.data?.checkoutUrl);
}

// What Hubtel's status service says about one payment, checked against the
// reference we sent. Only "Paid" counts.
export function readHubtelStatus(result: unknown, reference: string) {
  const r = result as {
    responseCode?: string;
    data?: {
      status?: string;
      clientReference?: string;
      amount?: number | string;
      currencyCode?: string;
      currencycode?: string;
    };
  } | null;
  const data = r?.data;
  if (r?.responseCode !== "0000" || !data || data.status !== "Paid")
    return null;
  if (data.clientReference !== reference)
    throw new Error("Payment reference mismatch.");
  return {
    amount: ghsToPesewas(
      typeof data.amount === "number" ? data.amount.toFixed(2) : data.amount,
    ),
    currency: data.currencyCode ?? data.currencycode ?? "GHS",
  };
}

export async function verifyHubtel(reference: string) {
  if (!HUBTEL_REFERENCE.test(reference))
    throw new Error("Invalid payment reference.");
  const payment = await db.payment.findUnique({ where: { reference } });
  if (!payment || payment.provider !== "HUBTEL")
    throw new Error("Payment not found.");
  const { auth, account } = settings();
  const response = await fetch(
    `${STATUS_URL}/${encodeURIComponent(account)}/status?clientReference=${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: auth, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    },
  );
  const paid = response.ok
    ? readHubtelStatus(await response.json().catch(() => null), reference)
    : null;
  if (!paid) throw new Error("Payment has not been verified yet.");
  return recordVerifiedPayment({ reference, provider: "HUBTEL", ...paid });
}
