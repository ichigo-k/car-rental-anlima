# Payment setup

Customers pay through **Hubtel Online Checkout** only, for now (Mobile Money and card on Hubtel's page). Paystack and Flutterwave v3 are still in the code so earlier payments through them can be checked and refunded, but they are not offered at checkout (`OFFERED_PROVIDERS` in `src/lib/payment-config.ts`). Card data and Mobile Money authorisation stay with the provider; this app never collects card numbers, CVVs or wallet PINs.

## Hubtel

1. In the Hubtel merchant dashboard, get the **API ID**, **API key** and the **merchant account (POS sales) number**, and put them in `.env`:

   ```dotenv
   HUBTEL_API_ID=your-api-id
   HUBTEL_API_KEY=your-api-key
   HUBTEL_COLLECTION_ACCOUNT=your-merchant-account-number
   # Hubtel's callback addresses, from Hubtel's callbacks docs
   HUBTEL_CALLBACK_IPS=
   ```

   For testing only, `HUBTEL_SANDBOX_URL=https://developers.hubtel.com/sandbox/v1` with sandbox keys (`sk_test_…`) routes every request to Hubtel's sandbox. Remove it and use production keys on the live site.

2. Ask Hubtel to **allow the server's IP address** for the transaction status service (`api-txnstatus.hubtel.com`). Every payment is confirmed through it; without the allow-listing, customers pay but bookings stay "awaiting payment" until staff check.
3. Restart the app (`bash deploy/update.sh`).

How it works:

- Checkout: `POST https://payproxyapi.hubtel.com/items/initiate` (Basic auth with API ID and key) with the amount in cedis, a client reference of at most 32 characters (`AN-…-xxxxxxxx`), and three links the app sets itself: the callback `https://YOUR_DOMAIN/api/webhooks/hubtel`, the return `…/api/payments/hubtel/return?reference=…` and the cancellation link. The customer is sent to the `checkoutUrl` Hubtel returns (only `*.hubtel.com` https links are accepted).
- Confirmation: `GET https://api-txnstatus.hubtel.com/transactions/{merchant account}/status?clientReference=…`. Only `status: "Paid"` with the same reference, GHS and the exact amount confirms the booking. Hubtel's callback is not signed, so it is accepted only from `HUBTEL_CALLBACK_IPS` (when set) and used only as a prompt to ask the status service; the return link, the customer's "check payment status" button and the notifications cron (every payment still waiting 5 minutes after checkout) ask too.
- Refunds: Hubtel's checkout has no refund API. Staff refund the customer in the Hubtel dashboard, then record the refund on the admin Payments page (it is recorded as done and the customer is told).

## Environment

Set these server-only variables in `.env` or your deployment environment:

```dotenv
BETTER_AUTH_URL=https://YOUR_DOMAIN
PAYSTACK_SECRET_KEY=your-paystack-test-secret
FLUTTERWAVE_SECRET_KEY=your-flutterwave-test-secret
FLUTTERWAVE_WEBHOOK_SECRET=your-flutterwave-webhook-secret-hash
```

Restart the app after changing keys. Do not prefix these secrets with `NEXT_PUBLIC_`. Hosted checkout does not require public keys or Flutterwave card-encryption keys.

## Paystack

1. Use a Ghana merchant account and enable Card and Mobile Money in its payment settings.
2. Start with a test secret key from the Paystack dashboard.
3. Register `https://YOUR_DOMAIN/api/webhooks/paystack` as the webhook URL in the matching test/live environment.
4. The app passes `https://YOUR_DOMAIN/api/payments/callback` during checkout initialisation.

Amounts are sent as integer pesewas. The webhook validates `x-paystack-signature` using HMAC SHA512 over the exact raw request body, then re-verifies the transaction with Paystack.

Official references: [initialise/verify transactions](https://paystack.com/docs/api/transaction/), [Ghana Mobile Money](https://paystack.com/docs/payments/payment-channels/), [webhooks](https://paystack.com/docs/payments/webhooks/).

## Flutterwave v3

1. Use a Ghana-enabled merchant account and enable card and Ghana Mobile Money payment methods.
2. Put the Flutterwave test secret key in `FLUTTERWAVE_SECRET_KEY`.
3. Set a long random Secret Hash in Flutterwave's v3 webhook settings and put the identical value in `FLUTTERWAVE_WEBHOOK_SECRET`.
4. Register `https://YOUR_DOMAIN/api/webhooks/flutterwave` and enable successful payment events and retries.
5. The checkout return URL is `https://YOUR_DOMAIN/api/payments/flutterwave/callback`.

The Standard API receives GHS major-unit amounts (for example GH₵1,224.56 is `"1224.56"`, while Paystack receives `122456`). The app supplies `card,mobilemoneyghana` and the reservation's expiry time. Flutterwave account-level payment preferences can override checkout options; check the merchant dashboard settings.

The v3 webhook checks `verif-hash` against the configured Secret Hash in constant time. It then re-fetches the transaction by ID and checks its reference, currency, exact amount and successful status. The manual status check uses Flutterwave's verify-by-reference endpoint.

Official references: [Standard hosted checkout](https://developer.flutterwave.com/docs/flutterwave-standard-1), [Ghana payment methods](https://developer.flutterwave.com/docs/payment-methods), [webhooks](https://developer.flutterwave.com/docs/webhooks), [verification](https://developer.flutterwave.com/docs/transaction-verification).

## Confirmation and exceptions

- The server charges the stored reservation total, including its saved discount and refundable deposit. Browser-submitted amounts are ignored.
- Customers can manually check an already-completed payment without starting a second checkout. There is no automatic page-refresh loop.
- Webhook redelivery and callback/webhook races do not duplicate confirmation or its audit entry.
- A payment received after a pending hold expires, or while its car is unavailable, does not falsely confirm a rental. Staff review the PAYMENT_REVIEW reservation.
- A second charge against a confirmed, active or completed rental is marked SUCCESS_REVIEW. The rental keeps its operational status so its car is not released accidentally. Staff arrange any refund in the provider dashboard.
- A successful callback alone is not trusted; it always triggers provider API verification.
- Unknown references from a shared provider account are ignored after webhook authentication. Invalid signatures are rejected.
- Finance staff see the provider, payment attempts and verification/review status under Admin → Payments & reports. Setup cards indicate whether environment keys are present, not whether merchant onboarding is approved.

## Validation before accepting real payments

`npm test` covers exact currency conversion, signatures and provider matching. `npm run test:payments` uses mocked provider responses against temporary database fixtures; it does not make financial transactions.

After adding real test keys, use each provider's official test checkout to verify card success, Mobile Money success/pending, cancellation, failed payments, webhook retries, expiry and duplicate callbacks. Webhooks need a reachable public HTTPS domain; localhost alone cannot receive provider callbacks. Test and live dashboard settings are separate. Live activation requires approved merchant accounts and live keys. No live payment or refund has been performed by this implementation.
