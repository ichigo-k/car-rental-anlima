---
name: hubtel-integrate
description: Rules for any Hubtel work in this project (Online Checkout payments, status checks, callbacks, refunds, sandbox and going live). Use before changing src/lib/hubtel.ts or anything that takes payment.
---

# Hubtel integration rules

Condensed from Hubtel's official skill at
https://developers.hubtel.com/skills/hubtel-integrate/SKILL.md (Hubtel's site
blocks direct downloads from this machine, so this is a summary, not the
original; open that URL for the full text).

## Where to read

- Docs index: https://developers.hubtel.com/llms.txt (add `.md` to any docs URL for Markdown).
- OpenAPI schemas: `https://developers.hubtel.com/openapi/v1/<service>.json` (list at `openapi/v1/index.json`).
- Copy field names exactly; casing differs by product. Online Checkout uses `callbackUrl` and `clientReference`; Receive Money uses `PrimaryCallbackUrl` and `ClientReference`.

## Production by default

- Hosts: `payproxyapi.hubtel.com` (Online Checkout), `rmp.hubtel.com` (Receive Money), `api-txnstatus.hubtel.com` (status checks). See `/docs/get-started/keys#base-urls`.
- Credentials live only in the server's git-ignored `.env`: `HUBTEL_API_ID`, `HUBTEL_API_KEY`, `HUBTEL_COLLECTION_ACCOUNT` (plus `HUBTEL_DISBURSEMENT_ACCOUNT` for payouts, `HUBTEL_SMS_CLIENT_ID` / `HUBTEL_SMS_CLIENT_SECRET` for SMS). The developer fills the values; never paste them into chat or commit them.
- Before the first live request: a merchant account, the server's IPs allow-listed by Hubtel, and (for SMS) an approved sender ID.

## Build order

Pick the product (Online Checkout for a website checkout; Direct Receive Money for a known customer number; Direct Send Money for payouts; SMS; or `/docs/guides/choose-a-payment-method`), read its guide and schema, write the code, then handle callbacks and reconciliation.

## Correctness rules

- Call Hubtel from the server only. Auth is HTTP Basic `API_ID:API_KEY`.
- `clientReference` identifies a transaction. On a timeout, check the original reference with the status API; do not resubmit or make a new reference until the outcome is known.
- A redirect back from checkout is not proof of payment. Only a callback confirmed by the Status Check API marks an order paid.
- Callbacks are not signed: accept them only from Hubtel's callback addresses (`/docs/callbacks`), fulfil each reference once, never move a paid order backwards, and answer 2xx quickly.
- Reconcile anything still pending after 5 minutes with the Status Check API.

## Sandbox (only when asked)

- Set `HUBTEL_SANDBOX_URL` to route requests through `https://developers.hubtel.com/sandbox/v1/<host prefix>/<path>`. Sandbox keys start with `sk_test_`.
- Test numbers: 233240000001 approved, 233240000003 declined, 233240000005 paid but callback lost, 233240000006 callback sent twice.
- Sandbox callbacks need a public tunnel (cloudflared, ngrok); keep the callback allow-list configurable.

## Going live

Remove `HUBTEL_SANDBOX_URL`, use production keys and account numbers from the server environment, set the callback allow-list to Hubtel's production callback addresses, follow `/docs/get-started/go-live`, and search the code for leftover sandbox values (`sk_test_`, test numbers).

## In this project

- Code: `src/lib/hubtel.ts` (checkout, status check, sandbox routing, callback allow-list), `src/app/api/webhooks/hubtel/route.ts` (callback), `src/app/api/payments/hubtel/return/route.ts` (return link), reconciliation in the notifications cron. Setup steps: `docs/payments.md`.
- Hubtel Online Checkout has no refund API here: staff refund in the Hubtel dashboard, then record it in admin (`refundedByStaff`).
