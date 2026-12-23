import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import { manualPaymentInput } from "@/lib/manual-payments";
import { recordManualPayment, StaffBookingError } from "@/lib/staff-booking";
// Records cash or another direct payment on a booking; an unpaid booking is
// confirmed.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let current;
  try {
    current = await requireStaff("booking.record");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!trustedOrigin(req))
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const parsed = manualPaymentInput.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 },
    );
  try {
    const { id } = await params;
    return NextResponse.json(
      await recordManualPayment(id, parsed.data, current.user.id),
    );
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof StaffBookingError
            ? e.message
            : "The payment could not be recorded. Please try again.",
      },
      { status: e instanceof StaffBookingError ? 409 : 500 },
    );
  }
}
