import { useSyncExternalStore } from "react";

// Cookie and storage consent (Ghana Data Protection Act 2012, GDPR).
//
// Strictly necessary items (the sign-in session, the booking-guide "seen"
// flag, and our own cookieless visit counts) need no consent and are not
// listed here. Everything else a visitor can switch off is one key of Consent.
// Add a key here, bump CONSENT_VERSION, and every visitor is asked again.
export type Consent = { chat: boolean };

export const CONSENT_COOKIE = "anlima_consent";
export const CONSENT_VERSION = 1;
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180;
export const CONSENT_EVENT = "anlima:consent-change";
export const CONSENT_OPEN_EVENT = "anlima:consent-open";

export function parseConsent(cookie: string): Consent | null {
  const entry = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${CONSENT_COOKIE}=`));
  if (!entry) return null;
  try {
    const value = JSON.parse(
      decodeURIComponent(entry.slice(CONSENT_COOKIE.length + 1)),
    );
    if (value?.v !== CONSENT_VERSION || typeof value.chat !== "boolean")
      return null;
    return { chat: value.chat };
  } catch {
    return null;
  }
}

export function saveConsent(consent: Consent) {
  const value = encodeURIComponent(
    JSON.stringify({ v: CONSENT_VERSION, chat: consent.chat }),
  );
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

export function openConsentSettings() {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_EVENT, onChange);
}

// undefined: not known yet (server render); null: the visitor has not chosen;
// otherwise their choice. The raw cookie string is the snapshot, so it stays
// stable between renders.
export function useConsent(): Consent | null | undefined {
  const cookie = useSyncExternalStore<string | undefined>(
    subscribe,
    () => document.cookie,
    () => undefined,
  );
  return cookie === undefined ? undefined : parseConsent(cookie);
}
