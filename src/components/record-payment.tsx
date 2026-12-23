"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { money } from "@/lib/catalogue";
import { PAYMENT_METHODS } from "@/lib/manual-payments";

// Fields for a payment taken by staff: how, how much, and a receipt note.
export function PaymentFields({ max }: { max?: number }) {
  return (
    <>
      <label>
        How they paid
        <select name="method" required defaultValue="CASH">
          {Object.entries(PAYMENT_METHODS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Amount paid (GHS)
        <input
          name="amount"
          type="number"
          min="1"
          step=".01"
          required
          defaultValue={max ? (max / 100).toFixed(2) : undefined}
          max={max ? (max / 100).toFixed(2) : undefined}
        />
      </label>
      <label className="wide-field">
        Receipt number or note · optional
        <input
          name="note"
          maxLength={300}
          placeholder="e.g. Receipt 0042, MoMo ref 12345678"
        />
      </label>
    </>
  );
}
export const readPayment = (f: FormData) => ({
  method: String(f.get("method")),
  amount: Math.round(Number(f.get("amount")) * 100),
  note: String(f.get("note") ?? "").trim() || undefined,
});

// Records cash or another direct payment on an existing booking.
export function RecordPayment({
  id,
  balance,
  unpaid,
}: {
  id: string;
  balance: number;
  unpaid: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!open)
    return (
      <button
        type="button"
        className="button secondary small"
        onClick={() => setOpen(true)}
      >
        Record payment
      </button>
    );
  return (
    <form
      className="stack admin-edit-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const payment = readPayment(new FormData(e.currentTarget));
        if (
          !window.confirm(
            `Record ${money(payment.amount)} received for this booking?${unpaid ? " The booking will be confirmed and the customer told." : ""}`,
          )
        )
          return;
        setBusy(true);
        setError("");
        const r = await fetch(`/api/admin/bookings/${id}/payments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payment),
        }).catch(() => null);
        const d = await r?.json().catch(() => null);
        setBusy(false);
        if (!r?.ok) return setError(d?.error ?? "Could not record it.");
        setOpen(false);
        router.refresh();
      }}
    >
      <h3>Record a payment</h3>
      <p className="field-hint">
        For money the customer paid ANLIMA directly. {money(balance)} is still
        owed.
        {unpaid && " Recording it confirms the booking."}
      </p>
      <div className="admin-form-grid">
        <PaymentFields max={balance} />
      </div>
      <div className="admin-form-actions">
        <button className="button small" disabled={busy}>
          {busy ? "Saving…" : "Record payment"}
        </button>
        <button
          type="button"
          className="button secondary small"
          disabled={busy}
          onClick={() => setOpen(false)}
        >
          Cancel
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
