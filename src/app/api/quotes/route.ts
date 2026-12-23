import { NextResponse } from "next/server";
import { z } from "zod";
import { session } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import { db } from "@/lib/db";
import { bookingWindowIssue, priceRental, PricingError } from "@/lib/pricing";
import { getFees } from "@/lib/fees";
import { rentalOptionsInput } from "@/lib/reservation";
import { CouponError, NO_OFFER, promotionQuote } from "@/lib/promotions";
import { AGENT_TERMS_NEEDED, agentState } from "@/lib/agents";
const input = rentalOptionsInput.extend({
  vehicleId: z.string().min(1).max(128),
  pickup: z.iso.datetime(),
  returnAt: z.iso.datetime(),
  couponCode: z
    .string()
    .trim()
    .toUpperCase()
    .max(40)
    .regex(/^[A-Z0-9-]*$/)
    .optional(),
});
export async function POST(req: Request) {
  try {
    if (!trustedOrigin(req))
      return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
    const current = await session();
    if (!current)
      return NextResponse.json(
        { error: "Sign in to check offers." },
        { status: 401 },
      );
    const agent = await db.user.findUniqueOrThrow({
      where: { id: current.user.id },
      select: {
        agentPercent: true,
        agentTermsVersion: true,
        agentTermsAcceptedAt: true,
      },
    });
    const state = agentState(agent);
    if (state === "TERMS")
      return NextResponse.json(
        { error: AGENT_TERMS_NEEDED, code: "AGENT_TERMS" },
        { status: 403 },
      );
    const agentPercent = state === "ACTIVE" ? agent.agentPercent : null;
    const v = input.parse(await req.json());
    const car = await db.vehicle.findUniqueOrThrow({
      where: { id: v.vehicleId },
    });
    if (car.status !== "AVAILABLE")
      return NextResponse.json(
        { error: "This car is not available." },
        { status: 409 },
      );
    const pickup = new Date(v.pickup),
      end = new Date(v.returnAt);
    const issue = bookingWindowIssue(pickup, end);
    if (issue) return NextResponse.json({ error: issue }, { status: 400 });
    const base = priceRental(
      pickup,
      end,
      car,
      v,
      await getFees(db),
      agentPercent,
    );
    if (agentPercent && v.couponCode)
      throw new CouponError("Coupons do not apply to your agent rate.");
    // Agents pay their own rate; public offers do not apply on top of it.
    const offer = agentPercent
      ? NO_OFFER
      : await promotionQuote(
          db,
          car.id,
          base.rentalAmount - base.durationDiscount,
          v.couponCode,
          new Date(),
        );
    const items = offer.discountAmount
      ? [
          ...base.items.slice(0, -1),
          {
            kind: "PROMOTION",
            label: offer.promotionName ?? "Offer",
            amount: -offer.discountAmount,
          },
          base.items.at(-1)!,
        ]
      : base.items;
    return NextResponse.json(
      { ...base, ...offer, items, total: base.total - offer.discountAmount },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof CouponError || e instanceof PricingError
            ? e.message
            : "Could not check the quote. Review your dates and try again.",
      },
      { status: 400 },
    );
  }
}
