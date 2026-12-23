import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { RecordBooking } from "@/components/record-booking";
export const dynamic = "force-dynamic";
export default async function NewBooking() {
  const current = await requireStaff();
  if (!can(current.user.role, "booking.record"))
    return (
      <section className="admin-panel">
        <h1>Access required.</h1>
        <p>Only administrators and managers can record bookings.</p>
      </section>
    );
  const cars = await db.vehicle.findMany({
    where: { status: "AVAILABLE" },
    select: { id: true, name: true, pickupPoints: true, driverOption: true },
    orderBy: { name: "asc" },
  });
  return (
    <>
      <div className="admin-top">
        <div>
          <p className="eyebrow">RESERVATION MANAGEMENT</p>
          <h1>Record a booking</h1>
          <p>
            For a customer or agent partner who paid ANLIMA directly, in cash,
            by mobile money or by bank transfer. The booking is confirmed at
            once and the customer gets the usual confirmation and reminders. A
            new customer also gets an email to set their password.
          </p>
        </div>
        <Link className="button secondary small" href="/admin/bookings">
          ← Bookings
        </Link>
      </div>
      <RecordBooking cars={cars} />
    </>
  );
}
