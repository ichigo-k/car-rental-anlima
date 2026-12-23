"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

// Staff make a customer an agent partner, change their discount, or remove
// it. Shown only on the staff Customers page.
export function AgentControls({
  id,
  percent,
  state,
  acceptedAt,
}: {
  id: string;
  percent: number | null;
  state: "NONE" | "TERMS" | "ACTIVE";
  acceptedAt: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(percent ? String(percent) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(next: number | null) {
    setBusy(true);
    setError("");
    const r = await fetch(`/api/admin/customers/${id}/agent`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ percent: next }),
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setError(d?.error ?? "Could not save.");
    if (next === null) setValue("");
    router.refresh();
  }
  return (
    <form
      className="agent-controls"
      onSubmit={(e) => {
        e.preventDefault();
        void save(Number(value));
      }}
    >
      <h3>Agent partner</h3>
      <p className="muted">
        {state === "NONE"
          ? "A normal customer. Make them an agent partner to give them a private discount on every car. They stay responsible for the car whoever drives it."
          : state === "TERMS"
            ? `Agent partner at ${percent}% off. Waiting for them to accept the agent terms on their dashboard; they cannot book until they do.`
            : `Agent partner at ${percent}% off daily rates. Agent terms accepted${acceptedAt ? ` on ${new Date(acceptedAt).toLocaleDateString("en-GB", { timeZone: "Africa/Accra" })}` : ""}.`}
      </p>
      <label>
        Discount on daily rates (%)
        <input
          type="number"
          min={1}
          max={90}
          step={1}
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <button className="button small" disabled={busy}>
        {state === "NONE" ? "Make agent partner" : "Save rate"}
      </button>
      {state !== "NONE" && (
        <button
          type="button"
          className="text-link danger"
          disabled={busy}
          onClick={() =>
            window.confirm(
              "Make this agent a normal customer again? Their bookings already made keep their price.",
            ) && void save(null)
          }
        >
          Remove agent status
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
