"use client";
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CONSENT_OPEN_EVENT,
  saveConsent,
  useConsent,
  type Consent,
} from "@/lib/consent";

const hiddenOn = (path: string) =>
  path.startsWith("/admin") || path.startsWith("/staff-security");

// Removes what the live chat stored in this browser. Its own cookies sit on
// tawk.to and are cleared by the reload, which also stops the script.
function clearChatStorage() {
  try {
    for (const store of [localStorage, sessionStorage])
      for (const key of Object.keys(store))
        if (/^(tawk|twk)/i.test(key)) store.removeItem(key);
  } catch {
    // Storage can be unavailable (private mode); nothing to clear then.
  }
}

export function CookieConsent() {
  const path = usePathname();
  const consent = useConsent();
  const [reopened, setReopened] = useState(false);
  const [custom, setCustom] = useState(false);
  const [picked, setPicked] = useState<boolean | null>(null);
  const titleId = useId();

  useEffect(() => {
    const open = () => {
      setReopened(true);
      setCustom(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, open);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, open);
  }, []);

  // The booking-guide pop-up waits while this is open, so they never stack.
  const visible =
    consent !== undefined && !hiddenOn(path) && (consent === null || reopened);
  useEffect(() => {
    if (!visible) return;
    document.documentElement.dataset.consent = "open";
    return () => {
      delete document.documentElement.dataset.consent;
    };
  }, [visible]);

  if (!visible) return null;
  const chat = picked ?? consent?.chat ?? false;

  const choose = (next: Consent) => {
    const withdrawn = consent?.chat === true && !next.chat;
    saveConsent(next);
    setReopened(false);
    setCustom(false);
    setPicked(null);
    if (withdrawn) {
      clearChatStorage();
      location.reload();
    }
  };

  return (
    <section
      className="consent"
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
    >
      <h2 id={titleId}>Your privacy choices</h2>
      <p>
        We use a few essential cookies to keep you signed in and your booking
        working. With your OK we also load our live chat, which is run by
        tawk.to and sets its own cookies.{" "}
        <Link href="/policies#privacy">Read how we use your data</Link>.
      </p>
      {custom && (
        <div className="consent-options">
          <label className="consent-option">
            <input type="checkbox" checked disabled />
            <span>
              <strong>Essential</strong>
              Sign-in, security and your booking in progress. Always on.
            </span>
          </label>
          <label className="consent-option">
            <input
              type="checkbox"
              checked={chat}
              onChange={(event) => setPicked(event.target.checked)}
            />
            <span>
              <strong>Live chat</strong>
              Talk to our team through tawk.to. Loads their script and cookies.
            </span>
          </label>
        </div>
      )}
      <div className="consent-actions">
        {custom ? (
          <button
            type="button"
            className="consent-btn consent-btn-solid"
            onClick={() => choose({ chat })}
          >
            Save my choices
          </button>
        ) : (
          <button
            type="button"
            className="consent-btn consent-btn-solid"
            onClick={() => choose({ chat: true })}
          >
            Accept all
          </button>
        )}
        <button
          type="button"
          className="consent-btn consent-btn-line"
          onClick={() => choose({ chat: false })}
        >
          Essential only
        </button>
        {!custom && (
          <button
            type="button"
            className="consent-link"
            onClick={() => setCustom(true)}
          >
            Customise
          </button>
        )}
      </div>
    </section>
  );
}

export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
    >
      Cookie settings
    </button>
  );
}
