"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

// An agent partner reads and accepts the agent terms before booking.
export function AgentTermsAccept({ terms }: { terms: string[] }) {
  const router = useRouter();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="agent-terms" aria-labelledby="agent-terms-title">
      <h2 id="agent-terms-title">Your ANLIMA agent partner terms</h2>
      <p>
        ANLIMA has set up your account as an agent partner. Please read and
        accept these terms to start booking at your agent rate.
      </p>
      <ol>
        {terms.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <label className="check">
        <input
          type="checkbox"
          checked={agree}
          onChange={(e) => setAgree(e.target.checked)}
        />
        I have read the agent terms and accept responsibility for every car I
        rent, whoever drives it.
      </label>
      <button
        type="button"
        className="button"
        disabled={!agree || busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          const r = await fetch("/api/account/agent-terms", {
            method: "POST",
          }).catch(() => null);
          const d = await r?.json().catch(() => null);
          setBusy(false);
          if (!r?.ok) return setError(d?.error ?? "Please try again.");
          router.refresh();
        }}
      >
        {busy ? "Saving…" : "Accept agent terms"}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
