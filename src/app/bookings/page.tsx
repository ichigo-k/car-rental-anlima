import Link from "next/link";
import { redirect } from "next/navigation";
import { CustomerShell } from "@/components/customer-shell";
import { ReservationPayment } from "@/components/reservation-payment";
import { CancelBooking } from "@/components/cancel-booking";
import { ReviewForm } from "@/components/review-form";
import { REVIEWABLE_STATUSES, shortName } from "@/lib/reviews";
import { VehicleImage } from "@/components/vehicle-image";
import { session } from "@/lib/auth";
import { db } from "@/lib/db";
import { documentSummary } from "@/lib/documents";
import { TrackOnView } from "@/components/analytics";
import { paymentOptions } from "@/lib/payment-config";
import { paymentNoticeState } from "@/lib/payment-options";
import { money } from "@/lib/catalogue";
import { isStaffRole } from "@/lib/auth-redirect";
import type { Metadata } from "next";
import { privatePage } from "@/lib/seo";
import { AgentTermsAccept } from "@/components/agent-terms";
import { AGENT_TERMS, agentState } from "@/lib/agents";
import { amountPaid, methodLabel } from "@/lib/manual-payments";
export const metadata: Metadata = privatePage("My bookings");
export const dynamic = "force-dynamic";
export default async function Bookings({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const current = await session();
  if (!current) redirect("/sign-in?next=/bookings");
  if (isStaffRole(current.user.role)) redirect("/admin");
  const bookings = await db.booking.findMany({
    where: { userId: current.user.id },
    include: {
      vehicle: true,
      payments: {
        select: {
          status: true,
          amount: true,
          provider: true,
          method: true,
          refunds: { select: { amount: true, status: true } },
        },
      },
      review: { select: { status: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const q = await searchParams;
  const now = new Date();
  const providers = paymentOptions();
  const paidBooking = bookings.find((b) => b.reference === q.reference);
  const paymentState = paymentNoticeState(
    paidBooking?.status,
    paidBooking?.payments.some((p) => p.status === "SUCCESS_REVIEW") ?? false,
    q.payment,
  );
  const pending = bookings.filter(
    (b) => b.status === "PENDING_PAYMENT" && b.holdExpiresAt > now,
  );
  const isHistory = (b: (typeof bookings)[number]) =>
    b.returnAt < now ||
    ["CANCELLED", "RETURNED", "CLOSED", "NO_SHOW"].includes(b.status) ||
    (b.status === "PENDING_PAYMENT" && b.holdExpiresAt <= now);
  const view = ["upcoming", "history"].includes(q.view ?? "") ? q.view : "all";
  const visible = bookings.filter((b) =>
    view === "history"
      ? isHistory(b)
      : view === "upcoming"
        ? !isHistory(b)
        : true,
  );
  const [favouriteCount, documents, account] = await Promise.all([
    db.favourite.count({ where: { userId: current.user.id } }),
    db.customerDocument.findMany({
      where: { userId: current.user.id },
      select: { kind: true, status: true },
    }),
    db.user.findUniqueOrThrow({
      where: { id: current.user.id },
      select: {
        agentPercent: true,
        agentTermsVersion: true,
        agentTermsAcceptedAt: true,
      },
    }),
  ]);
  const agent = agentState(account);
  // Remind customers with a trip ahead to upload or replace documents.
  const docs = documentSummary(documents);
  const docsNeeded =
    bookings.some((b) => ["CONFIRMED", "PAYMENT_REVIEW"].includes(b.status)) &&
    [docs.licence, docs.id].some((s) =>
      ["MISSING", "INCOMPLETE", "REJECTED"].includes(s),
    );
  return (
    <CustomerShell
      name={current.user.name}
      email={current.user.email}
      active="bookings"
    >
      <div className="customer-page">
        <div className="page-heading">
          <p className="account-breadcrumb">Account / Overview</p>
          <h1>Hello, {current.user.name.split(" ")[0]}.</h1>
          <p>Your reservations, all in one place.</p>
        </div>
        {agent === "TERMS" && <AgentTermsAccept terms={AGENT_TERMS} />}
        {agent === "ACTIVE" && (
          <details className="notice agent-active">
            <summary>
              Agent partner · your rate is {account.agentPercent}% off every
              car&apos;s daily price. Read the agent terms
            </summary>
            <ol>
              {AGENT_TERMS.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
          </details>
        )}
        {docsNeeded && (
          <p className="notice">
            Upload both sides of your driving licence and Ghana Card before
            pickup so our team can check them in advance.{" "}
            <Link href="/account/documents">Go to My documents</Link>
          </p>
        )}
        <div className="account-summary-grid">
          <div className="account-summary navy-tile">
            <span>Awaiting payment</span>
            <strong>{pending.length}</strong>
            <p>
              {pending.length
                ? "Complete payment below to confirm your car."
                : "You’re all caught up. Plan your next drive."}
            </p>
            <a href="#reservations">View reservations →</a>
          </div>
          <div className="account-summary">
            <span>Your journeys</span>
            <strong>{bookings.filter((b) => !isHistory(b)).length}</strong>
            <p>Current and upcoming reservations</p>
            <Link href="/fleet">Explore the fleet →</Link>
          </div>
          <div className="account-summary gold-tile">
            <span>Saved for the road</span>
            <strong>{favouriteCount}</strong>
            <p>Your favourite cars, ready when you are.</p>
            <Link href="/favourites">See favourite cars →</Link>
          </div>
        </div>
        {paymentState === "verified" && paidBooking && (
          <TrackOnView
            name="booking-confirmed"
            data={{ car: paidBooking.vehicle.slug, days: paidBooking.days }}
          />
        )}
        {q.payment &&
          ["verified", "pending", "review", "cancelled"].includes(
            paymentState ?? "",
          ) && (
            <p className="reservation-success" role="status">
              {paymentState === "verified"
                ? "Payment verified. Your reservation status is shown below."
                : paymentState === "review"
                  ? "Payment received and flagged for staff review. Check your reservation status below and contact the rental team before paying again."
                  : paymentState === "cancelled"
                    ? "Checkout was cancelled. You can try again while your payment window is open."
                    : "Payment has not been verified yet. If you have paid, use Check payment status below."}
            </p>
          )}
        {!q.payment &&
          q.reference &&
          bookings.some((b) => b.reference === q.reference) && (
            <p className="reservation-success" role="status">
              Reservation saved. If payment is still pending, complete it within
              the countdown below to confirm your car.
            </p>
          )}
        <div className="reservations-title" id="reservations">
          <h2>My reservations</h2>
          <Link className="text-link" href="/fleet">
            Find a car →
          </Link>
        </div>
        <nav className="reservation-tabs" aria-label="Filter reservations">
          {[
            ["all", "All reservations"],
            ["upcoming", "Current & upcoming"],
            ["history", "Past & expired"],
          ].map(([key, label]) => (
            <Link
              key={key}
              href={`/bookings${key === "all" ? "" : `?view=${key}`}#reservations`}
              aria-current={view === key ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        {!visible.length ? (
          <div className="empty">
            <h2>
              {bookings.length
                ? "No reservations in this view."
                : "Your next journey is waiting."}
            </h2>
            <p>
              {bookings.length
                ? "Try another tab or start planning your next trip."
                : "Choose a car, tell us your plans, and we’ll take it from there."}
            </p>
            <Link href="/fleet" className="button">
              Explore the fleet
            </Link>
          </div>
        ) : (
          <div className="booking-list">
            {visible.map((b) => (
              <article key={b.id} className="booking-row">
                <VehicleImage
                  slug={b.vehicle.slug}
                  image={b.vehicle.image}
                  name={b.vehicle.name}
                />
                <div>
                  <span className="muted">{b.reference}</span>
                  <h2>{b.vehicle.name}</h2>
                  <p>
                    {b.pickup.toLocaleString("en-GB", {
                      timeZone: "Africa/Accra",
                    })}{" "}
                    →{" "}
                    {b.returnAt.toLocaleString("en-GB", {
                      timeZone: "Africa/Accra",
                    })}
                  </p>
                  <p>{b.location}</p>
                  <p className="muted">
                    {b.customerName ?? current.user.name}
                    {b.ghanaCardLast4
                      ? ` · Ghana Card ending ${b.ghanaCardLast4}`
                      : ""}
                  </p>
                  <span className="status">
                    {b.status === "PENDING_PAYMENT" &&
                    b.holdExpiresAt < new Date()
                      ? "PAYMENT HOLD EXPIRED"
                      : b.status.replaceAll("_", " ")}
                  </span>
                  {b.status === "PAYMENT_REVIEW" && (
                    <p className="error">
                      Payment received. Staff must resolve vehicle availability
                      before confirming pickup.
                    </p>
                  )}
                </div>
                <div>
                  <h3>{money(b.total)}</h3>
                  {b.discountAmount > 0 && (
                    <p className="coupon-success">
                      {b.promotionName ?? "Offer"} · Saved{" "}
                      {money(b.discountAmount)}
                    </p>
                  )}
                  <p className="muted">
                    Includes {money(b.deposit)} refundable deposit
                  </p>
                  {(() => {
                    const paid = amountPaid(b.payments);
                    const manual = b.payments.find(
                      (p) => p.provider === "MANUAL",
                    );
                    if (!paid) return null;
                    return (
                      <p className="booking-paid">
                        Paid {money(paid)}
                        {manual ? ` · ${methodLabel(manual.method)}` : ""}
                        {paid < b.total &&
                          !["CANCELLED", "CLOSED"].includes(b.status) && (
                            <strong>
                              {" "}
                              · {money(b.total - paid)} still to pay at pickup
                            </strong>
                          )}
                      </p>
                    );
                  })()}
                  {b.status === "PENDING_PAYMENT" && (
                    <ReservationPayment
                      reference={b.reference}
                      providers={providers}
                      expiresAt={b.holdExpiresAt.toISOString()}
                      slug={b.vehicle.slug}
                    />
                  )}
                  {REVIEWABLE_STATUSES.includes(b.status) &&
                    (b.review ? (
                      <p className="muted">
                        {b.review.status === "PENDING"
                          ? "Thank you for your review. It will appear once checked."
                          : "Thank you for your review."}
                      </p>
                    ) : (
                      <ReviewForm
                        reference={b.reference}
                        defaultName={shortName(
                          b.customerName ?? current.user.name,
                        )}
                      />
                    ))}
                  {b.status === "CONFIRMED" && b.cancelRequestedAt ? (
                    <p className="muted">
                      Cancellation requested. Our team will contact you.
                    </p>
                  ) : (
                    ((b.status === "PENDING_PAYMENT" &&
                      b.holdExpiresAt > now) ||
                      (b.status === "CONFIRMED" && b.pickup > now)) && (
                      <CancelBooking
                        reference={b.reference}
                        paid={b.status === "CONFIRMED"}
                      />
                    )
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
