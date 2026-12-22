// Section-sized loading placeholders. Each one stands in for a single
// data-backed section while the rest of the page is already on screen.

export function CardGridSkeleton({
  count = 4,
  label = "Loading cars",
}: {
  count?: number;
  label?: string;
}) {
  return (
    <div className="loading-card-grid" role="status" aria-label={label}>
      {Array.from({ length: count }, (_, n) => (
        <div className="skeleton-panel" key={n} aria-hidden="true">
          <div className="skeleton skeleton-card-photo" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
          <div className="skeleton skeleton-action" />
        </div>
      ))}
    </div>
  );
}

export function FactsSkeleton() {
  return (
    <section
      className="hv-facts"
      role="status"
      aria-label="Loading ANLIMA at a glance"
    >
      {[1, 2, 3, 4].map((n) => (
        <div key={n} aria-hidden="true">
          <div className="skeleton sk-fact-number" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
        </div>
      ))}
    </section>
  );
}

export function ReviewsSkeleton() {
  return (
    <section
      className="design-testimonials"
      role="status"
      aria-label="Loading reviews"
    >
      <div className="sk-reviews" aria-hidden="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line short" />
      </div>
    </section>
  );
}

export function TextBlockSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="sk-text-block" role="status" aria-label="Loading">
      {Array.from({ length: lines }, (_, n) => (
        <div
          key={n}
          className={`skeleton skeleton-line ${n === lines - 1 ? "short" : ""}`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
