import type { PublicReview } from "@/lib/reviews";
// Approved customer reviews chosen by staff (Reviews in the dashboard).
// Nothing is shown until there is at least one. Shown as a centred grid:
// up to three per row, wrapping onto further rows.
export function Testimonials({ reviews }: { reviews: PublicReview[] }) {
  if (!reviews.length) return null;
  return (
    <section className="design-testimonials">
      <div className="design-section-heading">
        <p className="eyebrow">CUSTOMER EXPERIENCES</p>
        <h2>What Our Customers Say</h2>
        <p>Reviews from customers who have rented with ANLIMA.</p>
      </div>
      <div className="testimonial-grid">
        {reviews.map((r) => (
          <figure key={r.id}>
            <span
              className="testimonial-stars"
              role="img"
              aria-label={`${r.rating} out of 5 stars`}
            >
              {"★".repeat(r.rating)}
              <span aria-hidden="true">{"★".repeat(5 - r.rating)}</span>
            </span>
            <blockquote>“{r.text}”</blockquote>
            <figcaption>
              <span aria-hidden="true">
                {r.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)}
              </span>
              <div>
                {r.name}
                <small>Rented a {r.car}</small>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
