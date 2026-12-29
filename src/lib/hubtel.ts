import { db } from "./db";
import { ghsToPesewas, pesewasToGhs } from "./payment-options";
import { recordVerifiedPayment } from "./payment-verification";

// Hubtel Online Checkout. The customer pays on Hubtel's page (Mobile Money
// or card); the booking is confirmed only after Hubtel's transaction status
// service says the payment is "Paid" for the full amount. Hubtel's callback
// is not signed, so it is only a prompt to ask the status service.
//
// Follows .claude/skills/hubtel-integrate (Hubtel's integration rules).
//
// Settings, server .env only (from the Hubtel merchant dashboard):
//   HUBTEL_API_ID, HUBTEL_API_KEY   Basic auth for every request
//   HUBTEL_COLLECTION_ACCOUNT       merchant account (POS sales) number
//   HUBTEL_CALLBACK_IPS             Hubtel's callback addresses, comma separated
//   HUBTEL_SANDBOX_URL              only for testing: Hubtel's sandbox base URL
// The status service only answers from IP addresses Hubtel has allowed, so
// the server's IP must be registered with Hubtel.

// Production by default; with HUBTEL_SANDBOX_URL set, requests go to
// <sandbox>/<host prefix>/<path> instead.
export function hubtelUrl(host: "payproxyapi" | "api-txnstatus", path: string) {
  const sandbox = process.env.HUBTEL_SANDBOX_URL?.replace(/\/+$/, "");
  return sandbox
    ? `${sandbox}/${host}${path}`
    : `https://${host}.hubtel.com${path}`;
}

export function hubtelSettings() {
  const id = process.env.HUBTEL_API_ID;
  const key = process.env.HUBTEL_API_KEY;
  const account = process.env.HUBTEL_COLLECTION_ACCOUNT;
  if (!id || !key || !account) return null;
  return {
    auth: `Basic ${Buffer.from(`${id}:${key}`).toString("base64")}`,
    account,
  };
}

// Callbacks are not signed, so they are accepted only from the addresses
// Hubtel lists for its callbacks. Until the list is set, every callback is
// accepted, which is safe because a callback only prompts a status check.
export function callbackAllowed(ip: string | null, list?: string) {
  const allowed = (list ?? process.env.HUBTEL_CALLBACK_IPS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return !allowed.length || (!!ip && allowed.includes(ip));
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
  const response = await fetch(hubtelUrl("payproxyapi", "/items/initiate"), {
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
    hubtelUrl(
      "api-txnstatus",
      `/transactions/${encodeURIComponent(account)}/status?clientReference=${encodeURIComponent(reference)}`,
    ),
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

// Hubtel payments still awaiting confirmation 5 minutes after checkout
// started are checked again (a lost callback, or a customer who never came
// back). Run by the notifications cron. Older than two days: given up on.
export async function reconcileHubtel(now = new Date()) {
  if (!hubtelSettings()) return 0;
  const waiting = await db.payment.findMany({
    where: {
      provider: "HUBTEL",
      status: { in: ["PENDING", "FAILED"] },
      createdAt: {
        lte: new Date(now.getTime() - 5 * 60000),
        gte: new Date(now.getTime() - 2 * 86400000),
      },
      booking: { status: "PENDING_PAYMENT" },
    },
    select: { reference: true },
    take: 50,
  });
  const results = await Promise.allSettled(
    waiting.map((p) => verifyHubtel(p.reference)),
  );
  return results.filter((r) => r.status === "fulfilled").length;
}
