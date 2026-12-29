import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  ghsToPesewas,
  pesewasToGhs,
  hostedCheckoutUrl,
  paymentNoticeState,
} from "../src/lib/payment-options";
test("return URL parameters cannot claim an unverified payment succeeded", () => {
  assert.equal(
    paymentNoticeState("PENDING_PAYMENT", false, "verified"),
    "pending",
  );
  assert.equal(paymentNoticeState(undefined, false, "verified"), "pending");
  assert.equal(paymentNoticeState("CONFIRMED", false, "pending"), "verified");
  assert.equal(paymentNoticeState("CONFIRMED", true, "verified"), "review");
  assert.equal(
    paymentNoticeState("PAYMENT_REVIEW", false, "verified"),
    "review",
  );
  assert.equal(
    paymentNoticeState("PENDING_PAYMENT", false, "cancelled"),
    "cancelled",
  );
});
import {
  validPaystackSignature,
  sameSecret,
} from "../src/lib/payment-webhooks";
import { assertChargeMatches } from "../src/lib/payment-verification";
test("payment providers retain exact pesewas when converting GHS amounts", () => {
  for (const [minor, major] of [
    [1, "0.01"],
    [105, "1.05"],
    [122456, "1224.56"],
    [150000, "1500.00"],
  ] as const) {
    assert.equal(pesewasToGhs(minor), major);
    assert.equal(ghsToPesewas(major), minor);
    assert.equal(ghsToPesewas(Number(major)), minor);
  }
  for (const invalid of [
    null,
    undefined,
    NaN,
    Infinity,
    -1,
    0,
    "1.001",
    "1e3",
    "",
    {},
    "9007199254740991",
  ])
    assert.throws(() => ghsToPesewas(invalid));
});
test("checkout links are HTTPS links owned by the chosen payment provider", () => {
  assert.equal(
    hostedCheckoutUrl("https://checkout.paystack.com/test", "PAYSTACK"),
    "https://checkout.paystack.com/test",
  );
  assert.equal(
    hostedCheckoutUrl(
      "https://checkout.flutterwave.com/v3/hosted/pay/test",
      "FLUTTERWAVE",
    ),
    "https://checkout.flutterwave.com/v3/hosted/pay/test",
  );
  for (const url of [
    "http://checkout.paystack.com/test",
    "https://checkout.paystack.com.evil.example/test",
    "https://checkout.flutterwave.com/test",
    "https://user:pass@checkout.paystack.com/test",
    "javascript:alert(1)",
  ])
    assert.throws(() => hostedCheckoutUrl(url, "PAYSTACK"));
});
test("webhooks reject changed payloads, wrong secrets, and malformed signatures", () => {
  const body = '{"event":"charge.success"}',
    key = "unit-test-only-secret";
  const signature = createHmac("sha512", key).update(body).digest("hex");
  assert(validPaystackSignature(body, signature, key));
  assert(!validPaystackSignature(body + " ", signature, key));
  assert(!validPaystackSignature(body, "", key));
  assert(!validPaystackSignature(body, "é".repeat(128), key));
  assert(sameSecret("unit-webhook-secret", "unit-webhook-secret"));
  assert(!sameSecret("wrong-secret", "unit-webhook-secret"));
  assert(!sameSecret("", ""));
});
test("settlement requires an exact provider, reference, amount, and GHS currency match", () => {
  const payment = {
    reference: "ANL-test-1",
    provider: "PAYSTACK",
    amount: 122456,
  };
  const charge = { ...payment, provider: "PAYSTACK" as const, currency: "GHS" };
  assert.doesNotThrow(() => assertChargeMatches(charge, payment));
  for (const mismatch of [
    { amount: 122455 },
    { currency: "USD" },
    { reference: "ANL-other" },
    { provider: "FLUTTERWAVE" as const },
    { amount: 122456.1 },
  ])
    assert.throws(() =>
      assertChargeMatches({ ...charge, ...mismatch }, payment),
    );
});

test("Hubtel checkout sends cedis, a short reference and our own return links", async () => {
  const { hubtelCheckoutBody, hubtelCheckoutUrl, readHubtelStatus } =
    await import("../src/lib/hubtel");
  const body = hubtelCheckoutBody({
    reference: "AN-BC345D94FE5B-1a2b3c4d",
    amount: 156000,
    bookingReference: "AN-BC345D94FE5B",
    base: "https://anlimacarrental.com",
    account: "2012345",
    name: "Test Customer",
    email: "customer@example.com",
    phone: "233241234567",
  });
  assert.equal(body.totalAmount, 1560);
  assert.equal(body.clientReference.length <= 32, true);
  assert.equal(
    body.callbackUrl,
    "https://anlimacarrental.com/api/webhooks/hubtel",
  );
  assert.match(
    body.returnUrl,
    /\/api\/payments\/hubtel\/return\?reference=AN-BC345D94FE5B-1a2b3c4d$/,
  );
  assert.match(body.cancellationUrl, /cancelled=1$/);
  assert.throws(() =>
    hubtelCheckoutBody({
      ...body,
      reference: "x".repeat(33),
      amount: 100,
      bookingReference: "AN-1",
      base: "https://a",
      account: "1",
      name: "n",
      email: "e",
      phone: null,
    }),
  );

  assert.equal(
    hubtelCheckoutUrl("https://pay.hubtel.com/abc123"),
    "https://pay.hubtel.com/abc123",
  );
  for (const bad of [
    "http://pay.hubtel.com/abc",
    "https://pay.hubtel.com.evil.example/abc",
    "https://evilhubtel.com/abc",
    "https://user:pw@pay.hubtel.com/abc",
  ])
    assert.throws(() => hubtelCheckoutUrl(bad), bad);

  const ref = "AN-BC345D94FE5B-1a2b3c4d";
  const paid = {
    responseCode: "0000",
    data: {
      status: "Paid",
      clientReference: ref,
      amount: 1560,
      currencyCode: "GHS",
    },
  };
  assert.deepEqual(readHubtelStatus(paid, ref), {
    amount: 156000,
    currency: "GHS",
  });
  assert.deepEqual(
    readHubtelStatus({ ...paid, data: { ...paid.data, amount: 0.1 } }, ref),
    { amount: 10, currency: "GHS" },
  );
  assert.equal(
    readHubtelStatus(
      { ...paid, data: { ...paid.data, status: "Unpaid" } },
      ref,
    ),
    null,
  );
  assert.equal(
    readHubtelStatus(
      { ...paid, data: { ...paid.data, status: "Refunded" } },
      ref,
    ),
    null,
  );
  assert.equal(readHubtelStatus({ ...paid, responseCode: "2001" }, ref), null);
  assert.equal(readHubtelStatus(null, ref), null);
  assert.throws(() => readHubtelStatus(paid, "AN-OTHER-00000000"), /mismatch/);
});

test("only Hubtel is offered at checkout, and its refunds are made by staff", async () => {
  const { paymentOptions } = await import("../src/lib/payment-config");
  const { refundedByStaff, providerLabel } =
    await import("../src/lib/manual-payments");
  assert.deepEqual(
    paymentOptions().map((p) => p.id),
    ["HUBTEL"],
  );
  assert.equal(refundedByStaff("HUBTEL"), true);
  assert.equal(refundedByStaff("MANUAL"), true);
  assert.equal(refundedByStaff("PAYSTACK"), false);
  assert.equal(providerLabel("HUBTEL"), "Hubtel");
});

test("Hubtel requests go to production unless the sandbox is set, and callbacks can be limited to Hubtel's addresses", async () => {
  const { hubtelUrl, callbackAllowed } = await import("../src/lib/hubtel");
  const before = process.env.HUBTEL_SANDBOX_URL;
  delete process.env.HUBTEL_SANDBOX_URL;
  assert.equal(
    hubtelUrl("payproxyapi", "/items/initiate"),
    "https://payproxyapi.hubtel.com/items/initiate",
  );
  process.env.HUBTEL_SANDBOX_URL = "https://developers.hubtel.com/sandbox/v1/";
  assert.equal(
    hubtelUrl("api-txnstatus", "/transactions/1/status"),
    "https://developers.hubtel.com/sandbox/v1/api-txnstatus/transactions/1/status",
  );
  if (before === undefined) delete process.env.HUBTEL_SANDBOX_URL;
  else process.env.HUBTEL_SANDBOX_URL = before;
  assert.equal(callbackAllowed("1.2.3.4", ""), true, "no list yet: allowed");
  assert.equal(callbackAllowed("1.2.3.4", "1.2.3.4, 5.6.7.8"), true);
  assert.equal(callbackAllowed("9.9.9.9", "1.2.3.4, 5.6.7.8"), false);
  assert.equal(callbackAllowed(null, "1.2.3.4"), false);
});
