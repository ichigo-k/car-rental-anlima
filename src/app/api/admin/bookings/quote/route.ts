import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import {
  staffBookingInput,
  StaffBookingError,
  staffQuote,
} from "@/lib/staff-booking";
const input = staffBookingInput
  .pick({ vehicleId: true, pickup: true, returnAt: true, withDriver: true })
  // While staff are still typing, an incomplete email is ignored.
  .extend({ email: z.string().trim().max(254).optional() });
// The price of a booking staff are about to record, with the customer's
// agent rate if they have one.
export async function POST(req: Request) {
  try {
    await requireStaff("booking.record");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!trustedOrigin(req))
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 },
    );
  try {
    return NextResponse.json(await staffQuote(parsed.data), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof StaffBookingError
            ? e.message
            : "Could not work out the price.",
      },
      { status: 400 },
    );
  }
}
