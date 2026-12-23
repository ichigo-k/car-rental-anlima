import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import {
  recordStaffBooking,
  staffBookingInput,
  StaffBookingError,
} from "@/lib/staff-booking";
// Books a car for a customer who paid staff directly (cash, direct mobile
// money, bank transfer) and confirms it.
export async function POST(req: Request) {
  let current;
  try {
    current = await requireStaff("booking.record");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!trustedOrigin(req))
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const parsed = staffBookingInput.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 },
    );
  try {
    return NextResponse.json(
      await recordStaffBooking(parsed.data, current.user.id),
    );
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof StaffBookingError
            ? e.message
            : "The booking could not be saved. Please try again.",
      },
      { status: e instanceof StaffBookingError ? 409 : 500 },
    );
  }
}
