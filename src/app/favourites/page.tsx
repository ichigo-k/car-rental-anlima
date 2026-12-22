import { redirect } from "next/navigation";
import { CustomerShell } from "@/components/customer-shell";
import { VehicleCard } from "@/components/vehicle-card";
import { AccountEmpty } from "@/components/account-empty";
import { BRAND_PHOTOS } from "@/lib/showcase";
import { session } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaffRole } from "@/lib/auth-redirect";
import type { Metadata } from "next";
import { privatePage } from "@/lib/seo";
export const metadata: Metadata = privatePage("Saved cars");
export const dynamic = "force-dynamic";
export default async function Favourites() {
  const current = await session();
  if (!current) redirect("/sign-in?next=/favourites");
  if (isStaffRole(current.user.role)) redirect("/admin");
  const favourites = await db.favourite.findMany({
    where: { userId: current.user.id },
    include: { vehicle: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <CustomerShell
      name={current.user.name}
      email={current.user.email}
      active="favourites"
    >
      <div className="acct-page">
        <header className="acct-head">
          <h1>Your favourite cars.</h1>
          <p>A shortlist for your next journey.</p>
        </header>
        {favourites.length ? (
          <div className="fleet-grid">
            {favourites.map((f) => (
              <VehicleCard key={f.vehicleId} car={f.vehicle} />
            ))}
          </div>
        ) : (
          <AccountEmpty
            title="A little inspiration for the road."
            text="Tap the heart on a car to save it here."
            action="Explore cars"
            photo={BRAND_PHOTOS.sunset}
          />
        )}
      </div>
    </CustomerShell>
  );
}
