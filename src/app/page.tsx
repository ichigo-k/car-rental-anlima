import Image from "next/image";
import { Sora } from "next/font/google";
import Link from "next/link";
import { Suspense, cache } from "react";
import { Header, Footer } from "@/components/header";
import { ArrowUpRight } from "@/components/icons";
import { SearchForm } from "@/components/search-form";
import { VehicleCard } from "@/components/vehicle-card";
import { Faq } from "@/components/marketing-sections";
import {
  CardGridSkeleton,
  FactsSkeleton,
  ReviewsSkeleton,
} from "@/components/skeletons";
import { db } from "@/lib/db";
import { money } from "@/lib/catalogue";
import { Testimonials } from "@/components/testimonials";
import { publicReviews } from "@/lib/reviews";
import type { Metadata } from "next";
import { publicPage } from "@/lib/seo";
export const metadata: Metadata = publicPage(
  undefined,
  "Rent a car in Accra with ANLIMA. Compare saloons, SUVs, pickups and executive cars, see the full price up front and book online with secure payment.",
  "/",
);
// Fleet, rates and reviews are live. The page shell (header, hero, search,
// copy, FAQ, footer) is sent at once; only those three sections stream in.
export const dynamic = "force-dynamic";
const display = Sora({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-display",
});
// One query per request, shared by the facts row and the fleet grid.
const availableCars = cache(() =>
  db.vehicle.findMany({
    where: { status: "AVAILABLE" },
    orderBy: { dailyRate: "asc" },
  }),
);
const pillars = [
  [
    "Chauffeur or Self-Drive",
    "Choose between flexible self-drive or vetted professional drivers for business and upcountry trips.",
  ],
  [
    "15-Minute Digital Checkout",
    "Select your dates, upload your license, and lock in your reservation online.",
  ],
  [
    "Upfront Cedi Pricing",
    "Review full daily rates, deposits, and insurance terms before you pay.",
  ],
  [
    "24/7 Accra Roadside Support",
    "Direct phone and WhatsApp assistance throughout your rental period.",
  ],
];
const steps = [
  [
    "Choose Your Car",
    "Filter by vehicle class, seating, and transmission to match your trip.",
  ],
  [
    "Confirm Dates & Details",
    "Pick your dates, select self-drive or chauffeur service, and complete payment.",
  ],
  [
    "Pick Up & Drive",
    "Collect your keys at Kotoka Airport, Cantonments, or request doorstep delivery.",
  ],
];

async function Facts() {
  const available = await availableCars();
  const lowest = available[0]?.dailyRate;
  return (
    <section className="hv-facts" aria-label="ANLIMA at a glance">
      <div>
        <strong>{available.length}</strong>
        <p>cars available to book online right now</p>
      </div>
      <div>
        <strong>{lowest ? money(lowest) : "—"}</strong>
        <p>lowest daily rate; the deposit is shown before you pay</p>
      </div>
      <div>
        <strong>15 min</strong>
        <p>to pay once you reserve; the car is held for you meanwhile</p>
      </div>
      <div>
        <strong>Card &amp; MoMo</strong>
        <p>secure payment through Paystack or Flutterwave</p>
      </div>
    </section>
  );
}

async function FleetGrid() {
  const fleet = (await availableCars()).slice(0, 4);
  if (!fleet.length)
    return (
      <p className="empty">
        No cars are currently available. Please check back soon.
      </p>
    );
  return (
    <div className="fleet-grid" data-tour="fleet">
      {fleet.map((car) => (
        <VehicleCard car={car} key={car.id} />
      ))}
    </div>
  );
}

async function Reviews() {
  return <Testimonials reviews={await publicReviews(db)} />;
}

export default function Home() {
  return (
    <>
      <main className={`home-v2 ${display.variable}`}>
        <section
          className="design-hero home-hero restored-hero hv-photo-hero"
          aria-labelledby="hv-title"
        >
          <div className="design-hero-media">
            <Image
              className="design-hero-photo"
              src="/images/figma/home-imgEnhanceThisImage2K20261006134800Photoroom1.png"
              alt="Silver SUV on an open coastal road"
              fill
              preload
              sizes="(max-width: 760px) 100vw, 125vw"
            />
          </div>
          <Header overlay active="Home" />
          <div className="design-hero-copy">
            <h1 id="hv-title">Reliable rentals across Accra &amp; beyond.</h1>
            <p>
              Self-drive or chauffeur-driven SUVs, saloons, and pickups.
              Transparent daily rates in Cedis—no hidden airport fees.
            </p>
            <ul className="hv-assurances" aria-label="Booking at a glance">
              <li>Self-drive or chauffeur</li>
              <li>Airport or city pickup</li>
              <li>Pay by card or MoMo</li>
            </ul>
          </div>
          <div className="design-hero-search hv-search" data-tour="search">
            <SearchForm />
          </div>
        </section>

        <Suspense fallback={<FactsSkeleton />}>
          <Facts />
        </Suspense>

        <section className="hv-fleet" aria-labelledby="hv-fleet-title">
          <div className="hv-head">
            <h2 id="hv-fleet-title">The fleet</h2>
            <p>
              Inspected, insured, and ready for city traffic or upcountry
              roads.
            </p>
            <Link className="hv-pill hv-pill-line" href="/fleet">
              View all cars <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <Suspense fallback={<CardGridSkeleton />}>
            <FleetGrid />
          </Suspense>
        </section>

        <section className="hv-why" id="about" aria-labelledby="hv-why-title">
          <h2 id="hv-why-title">Why renters choose ANLIMA</h2>
          <div className="hv-pillars">
            {pillars.map(([title, text]) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="hv-steps"
          id="how-it-works"
          aria-labelledby="hv-steps-title"
        >
          <div className="hv-steps-intro">
            <h2 id="hv-steps-title">Rent a car in three steps</h2>
            <Image
              className="hv-steps-car"
              src="/images/figma/cars-imgPngfindComCarFrontPng9499801.png"
              alt=""
              width={822}
              height={628}
              sizes="(max-width: 760px) 60vw, 300px"
            />
            <Link className="hv-pill hv-pill-light" href="/how-it-works">
              Full booking guide <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <ol>
            {steps.map(([title, text], i) => (
              <li key={title}>
                <span aria-hidden="true">0{i + 1}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <Suspense fallback={<ReviewsSkeleton />}>
          <Reviews />
        </Suspense>
        <Faq />

        <section className="hv-cta" aria-labelledby="hv-cta-title">
          <h2 id="hv-cta-title">Ready to hit the road?</h2>
          <p>
            Compare cars, pick your dates and reserve online. Drive yourself or
            book with a professional driver.
          </p>
          <Link className="hv-pill hv-pill-solid" href="/fleet#browse">
            Book your car <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          <Image
            className="hv-cta-car"
            src="/images/figma/home-imgCar1.png"
            alt=""
            width={900}
            height={900}
            sizes="(max-width: 760px) 80vw, 520px"
          />
        </section>
      </main>
      <Footer />
    </>
  );
}
