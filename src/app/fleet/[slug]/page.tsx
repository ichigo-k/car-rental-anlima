import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Suspense, cache } from "react";
import { Header, Footer } from "@/components/header";
import { TrackOnView } from "@/components/analytics";
import { BookingForm } from "@/components/booking-form";
import { db } from "@/lib/db";
import { session } from "@/lib/auth";
import { isStaffRole } from "@/lib/auth-redirect";
import { FavouriteButton } from "@/components/favourites";
import { VehicleImage } from "@/components/vehicle-image";
import { money } from "@/lib/catalogue";
import { documentSummary, documentsReady } from "@/lib/documents";
import { privatePage, publicPage } from "@/lib/seo";
import { Users, SteeringWheel, GasPump, ArrowLeft } from "@/components/icons";
export const dynamic = "force-dynamic";
// One lookup per request, shared by the metadata and the page.
const findCar = cache((slug: string) =>
  db.vehicle.findUnique({ where: { slug } }),
);
type Car = NonNullable<Awaited<ReturnType<typeof findCar>>>;
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const car = await findCar(slug);
  if (!car || car.status === "INACTIVE") return privatePage();
  return publicPage(
    `${car.name} Rental in Accra`,
    `Rent the ${car.name} in Accra from ${money(car.dailyRate)} a day. ${car.description}`.slice(
      0,
      300,
    ),
    `/fleet/${car.slug}`,
    car.image,
  );
}
// The booking panel depends on who is signed in and their documents; it
// streams in while the car itself is already on screen.
async function BookingPanel({
  car,
  q,
}: {
  car: Car;
  q: Record<string, string | undefined>;
}) {
  const current = await session();
  const documents = current
    ? (
        await db.customerDocument.findMany({
          where: { userId: current.user.id },
          select: { id: true, kind: true, status: true, rejectionReason: true },
        })
      ).map((d) => ({
        id: d.id,
        kind: d.kind,
        status: d.status,
        reason: d.rejectionReason,
      }))
    : [];
  if (isStaffRole(current?.user.role)) redirect("/admin/fleet");
  return (
    <BookingForm
      car={{
        id: car.id,
        slug: car.slug,
        dailyRate: car.dailyRate,
        deposit: car.deposit,
        pickupPoints: car.pickupPoints,
        status: car.status,
        driverOption: car.driverOption,
        withDriverRate: car.withDriverRate,
      }}
      initial={q}
      documents={documents}
      documentsReady={documentsReady(documentSummary(documents))}
      user={
        current
          ? {
              name: current.user.name,
              email: current.user.email,
              emailVerified: current.user.emailVerified,
              phone: current.user.phoneNumberVerified
                ? (current.user.phoneNumber ?? null)
                : null,
            }
          : null
      }
    />
  );
}

function BookingPanelSkeleton() {
  return (
    <div className="sk-booking" role="status" aria-label="Loading booking form">
      <div className="skeleton skeleton-title" aria-hidden="true" />
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="skeleton sk-booking-field" aria-hidden="true" />
      ))}
      <div className="skeleton skeleton-action" aria-hidden="true" />
    </div>
  );
}

export default async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug } = await params;
  const q = await searchParams;
  const car = await findCar(slug);
  if (!car) notFound();
  return (
    <>
      <Header active="Cars" />
      <TrackOnView
        name="car-viewed"
        data={{ car: car.slug, category: car.category }}
      />
      <main className="section reservation-page">
        <Link href="/fleet" className="text-link">
          <ArrowLeft /> Back to the fleet
        </Link>
        <div className="reservation-flow">
          <span className="completed">01 Choose a car</span>
          <span aria-hidden="true">→</span>
          <strong>02 Your reservation</strong>
          <span aria-hidden="true">→</span>
          <span>03 Confirm & pay</span>
        </div>
        <div className="detail-grid">
          <div className="reservation-car-summary">
            <div className="reservation-car-photo">
              <VehicleImage slug={car.slug} image={car.image} name={car.name} />
              <FavouriteButton vehicleId={car.id} name={car.name} />
            </div>
            <p className="eyebrow">{car.category}</p>
            <h1>{car.name}</h1>
            <div className="car-summary-rate">
              <strong>{money(car.dailyRate)}</strong>
              <span> / day</span>
            </div>
            <p className="lead">{car.description}</p>
            <div className="specs">
              <span>
                <Users />
                {car.seats} seats
              </span>
              <span>
                <SteeringWheel />
                {car.transmission}
              </span>
              <span>
                <GasPump />
                {car.fuel}
              </span>
            </div>
            <h3>Good to know before you go</h3>
            <p>
              Bring a valid driving licence and identification at pickup. Return
              with the same fuel level. No smoking; authorised drivers only.
            </p>
            <Link href="/policies" className="text-link">
              Read the full rental guide
            </Link>
          </div>
          <aside className="booking-panel">
            <Suspense fallback={<BookingPanelSkeleton />}>
              <BookingPanel car={car} q={q} />
            </Suspense>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
