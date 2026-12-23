"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { money } from "@/lib/catalogue";
import { PaymentFields, readPayment } from "./record-payment";
import { StaffDocuments } from "./staff-documents";

type Car = {
  id: string;
  name: string;
  pickupPoints: string[];
  driverOption: string;
};
type Quote = {
  items: { kind: string; label: string; amount: number }[];
  total: number;
  agentPercent: number | null;
  existingCustomer: { name: string } | null;
};
const iso = (local: string) => (local ? new Date(local).toISOString() : "");

// Staff book a car for a customer who paid directly and confirm it.
export function RecordBooking({ cars }: { cars: Car[] }) {
  const [email, setEmail] = useState("");
  const [carId, setCarId] = useState(cars[0]?.id ?? "");
  const [pickup, setPickup] = useState("");
  const [returnAt, setReturnAt] = useState("");
  const [driver, setDriver] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{
    reference: string;
    invited: boolean;
    email: string;
    userId: string;
    documents: Record<string, { id: string; status: string }>;
  } | null>(null);
  const car = cars.find((c) => c.id === carId);
  const withDriver =
    car?.driverOption === "CHAUFFEUR_ONLY" ||
    (car?.driverOption === "BOTH" && driver);

  useEffect(() => {
    setQuote(null);
    setQuoteError("");
    if (!carId || !pickup || !returnAt) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const r = await fetch("/api/admin/bookings/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId: carId,
          pickup: iso(pickup),
          returnAt: iso(returnAt),
          withDriver,
          email: email.trim() || undefined,
        }),
        signal: controller.signal,
      }).catch(() => null);
      if (controller.signal.aborted) return;
      const d = await r?.json().catch(() => null);
      if (!r?.ok) setQuoteError(d?.error ?? "Could not work out the price.");
      else setQuote(d);
    }, 400);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [carId, pickup, returnAt, withDriver, email]);

  if (done)
    return (
      <section className="admin-panel stack">
        <h2>Booking {done.reference} is confirmed.</h2>
        <p>
          The customer has been sent the booking confirmation and will get the
          pickup and return reminders.
          {done.invited &&
            ` We also emailed ${done.email} a link to choose a password, so they can sign in and see the booking.`}
        </p>
        <StaffDocuments userId={done.userId} docs={done.documents} />
        <div className="admin-form-actions">
          <Link
            className="button small"
            href={`/admin/bookings?q=${done.reference}`}
          >
            Open the booking
          </Link>
          <button
            type="button"
            className="button secondary small"
            onClick={() => window.location.reload()}
          >
            Record another
          </button>
        </div>
      </section>
    );
  if (!cars.length)
    return (
      <p className="admin-panel">
        No cars are available. Set a car to Available in Fleet first.
      </p>
    );
  return (
    <form
      className="admin-panel stack record-booking"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!quote) return setError("Wait for the price to show first.");
        const f = new FormData(e.currentTarget);
        const payment = readPayment(f);
        if (
          !window.confirm(
            `Confirm this booking for ${String(f.get("name"))}, with ${money(payment.amount)} paid of ${money(quote.total)}?`,
          )
        )
          return;
        setBusy(true);
        setError("");
        const r = await fetch("/api/admin/bookings/record", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            name: String(f.get("name")),
            phone: String(f.get("phone")),
            vehicleId: carId,
            pickup: iso(pickup),
            returnAt: iso(returnAt),
            location: String(f.get("location")),
            withDriver,
            payment,
          }),
        }).catch(() => null);
        const d = await r?.json().catch(() => null);
        setBusy(false);
        if (!r?.ok)
          return setError(d?.error ?? "The booking could not be saved.");
        setDone({ ...d, email: email.trim() });
      }}
    >
      <h2>Customer</h2>
      <div className="admin-form-grid">
        <label>
          Email address
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label>
          Full name
          <input name="name" required minLength={2} maxLength={120} />
        </label>
        <label>
          Mobile number
          <input name="phone" type="tel" required placeholder="024 123 4567" />
        </label>
      </div>
      {quote?.existingCustomer ? (
        <p className="field-hint">
          Existing customer: {quote.existingCustomer.name}. The booking goes on
          their account.
        </p>
      ) : (
        <p className="field-hint">
          If this email has no account yet, one is created and the customer is
          emailed a link to set their password.
        </p>
      )}
      <h2>Car and dates</h2>
      <div className="admin-form-grid">
        <label>
          Car
          <select
            value={carId}
            onChange={(e) => setCarId(e.target.value)}
            required
          >
            {cars.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Pickup point
          <select name="location" required key={carId}>
            {car?.pickupPoints.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Pickup (Ghana time)
          <input
            type="datetime-local"
            required
            value={pickup}
            onChange={(e) => setPickup(e.target.value)}
          />
        </label>
        <label>
          Return (Ghana time)
          <input
            type="datetime-local"
            required
            value={returnAt}
            min={pickup || undefined}
            onChange={(e) => setReturnAt(e.target.value)}
          />
        </label>
        {car?.driverOption === "BOTH" && (
          <label className="check">
            <input
              type="checkbox"
              checked={driver}
              onChange={(e) => setDriver(e.target.checked)}
            />
            With an ANLIMA driver
          </label>
        )}
        {car?.driverOption === "CHAUFFEUR_ONLY" && (
          <p className="field-hint">This car is only rented with a driver.</p>
        )}
      </div>
      <div className="quote reservation-quote" aria-live="polite">
        {quote ? (
          <>
            {quote.agentPercent && (
              <p className="agent-badge-line">
                Agent partner rate: {quote.agentPercent}% off
              </p>
            )}
            {quote.items.map((i) => (
              <p key={i.kind + i.label}>
                <span>{i.label}</span>
                <span>{money(i.amount)}</span>
              </p>
            ))}
            <p className="quote-total">
              <strong>Total</strong>
              <strong>{money(quote.total)}</strong>
            </p>
          </>
        ) : quoteError ? (
          <p className="error" role="alert">
            {quoteError}
          </p>
        ) : (
          <p className="muted">Choose the car and dates to see the price.</p>
        )}
      </div>
      <h2>Payment received</h2>
      <div className="admin-form-grid" key={quote?.total ?? 0}>
        <PaymentFields max={quote?.total} />
      </div>
      <p className="field-hint">
        If they paid part now, enter what they paid; the rest shows as still
        owed on the booking and to the customer.
      </p>
      <div className="admin-form-actions">
        <button className="button" disabled={busy || !quote}>
          {busy ? "Saving…" : "Confirm booking"}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
