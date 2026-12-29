import { NextResponse } from "next/server";
import { verifyHubtel } from "@/lib/hubtel";
import { paymentReturnUrl } from "@/lib/payment-status";

// The customer comes back here from Hubtel's checkout page. Nothing in the
// link is trusted: the payment is checked with Hubtel's status service.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  try {
    const result = await verifyHubtel(q.get("reference") ?? "");
    return NextResponse.redirect(
      paymentReturnUrl(result.review ? "review" : "verified", result.reference),
    );
  } catch {
    return NextResponse.redirect(
      paymentReturnUrl(q.get("cancelled") ? "cancelled" : "pending"),
    );
  }
}
