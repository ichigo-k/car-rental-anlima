import Link from "next/link";
import { Suspense, cache } from "react";
import type { Metadata } from "next";
import { CardGridSkeleton } from "@/components/skeletons";
import { Header, Footer } from "@/components/header";
import { FleetBrowser } from "@/components/fleet-browser";
import { SearchForm } from "@/components/search-form";
import { searchCars } from "@/lib/car-search";
import { privatePage } from "@/lib/seo";
// Search results get their own page: each search is different, so it stays
// out of search engines.
export const metadata: Metadata = privatePage("Available cars");
export const dynamic = "force-dynamic";
const when = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    timeZone: "Africa/Accra",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
type Query = Record<string, string | undefined>;
// The heading and the results both need the search; run it once per request.
const runSearch = cache((key: string) => searchCars(JSON.parse(key) as Query));

async function ResultsHeading({ q }: { q: Query }) {
  const { error, cars } = await runSearch(JSON.stringify(q));
  return (
    <>
      <h1>
        {error
          ? "Check your dates"
          : `${cars.length} ${cars.length === 1 ? "car" : "cars"} available`}
      </h1>
      {!error && (
        <p>
          {when(q.pickup!)} to {when(q.returnAt!)}
          {q.location ? ` · ${q.location}` : ""}
        </p>
      )}
    </>
  );
}

async function Results({ q }: { q: Query }) {
  const { error, cars, query } = await runSearch(JSON.stringify(q));
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  if (!cars.length)
    return (
      <div className="empty">
        <h2>No cars are free for these dates.</h2>
        <p>Try different dates or another pickup point.</p>
        <Link className="button" href="/fleet">
          See all cars
        </Link>
      </div>
    );
  return (
    <FleetBrowser
      key={`${query}:${q.category ?? ""}`}
      cars={cars}
      query={query}
      initialCategory={q.category}
    />
  );
}

// The header, search box and footer are sent at once; the count and the
// matching cars stream in behind placeholders.
export default async function Search({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const q = await searchParams;
  const key = JSON.stringify(q);
  return (
    <>
      <Header active="Cars" />
      <main className="search-results">
        <div className="design-container">
          <div className="search-results-heading">
            <p className="eyebrow">YOUR SEARCH</p>
            <Suspense
              key={key}
              fallback={
                <div role="status" aria-label="Searching for cars">
                  <div className="skeleton skeleton-title" />
                  <div className="skeleton skeleton-line short" />
                </div>
              }
            >
              <ResultsHeading q={q} />
            </Suspense>
          </div>
          <div className="fleet-search-panel">
            <SearchForm initial={q} />
            <p>All times are in Ghana time (GMT).</p>
          </div>
          <Suspense
            key={key}
            fallback={<CardGridSkeleton count={8} label="Finding free cars" />}
          >
            <Results q={q} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
