import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  HUBTEL_REFERENCE,
  callbackAllowed,
  hubtelSettings,
  verifyHubtel,
} from "@/lib/hubtel";

// Hubtel's checkout callback. It is not signed, so its contents are never
// trusted: it only names a payment, which is then checked with Hubtel's
// status service before anything changes.
export async function POST(req: Request) {
  if (!hubtelSettings())
    return NextResponse.json(
      { error: "Provider unavailable" },
      { status: 503 },
    );
  // nginx sets X-Real-IP to the caller's address.
  if (!callbackAllowed(req.headers.get("x-real-ip")))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await req.text();
  if (Buffer.byteLength(body) > 100000)
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const reference =
    event?.Data?.ClientReference ?? event?.data?.clientReference;
  if (typeof reference !== "string" || !HUBTEL_REFERENCE.test(reference))
    return NextResponse.json({ received: true });
  const payment = await db.payment.findUnique({ where: { reference } });
  if (payment?.provider !== "HUBTEL" || payment.status !== "PENDING")
    return NextResponse.json({ received: true });
  try {
    await verifyHubtel(reference);
  } catch {
    // Not paid (yet), or the status service did not answer. The customer's
    // return and the "check payment status" button check again.
  }
  return NextResponse.json({ received: true });
}
