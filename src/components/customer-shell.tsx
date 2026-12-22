import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  Car,
  CalendarBlank,
  ShieldCheck,
  ArrowUpRight,
  IdentificationCard,
} from "./icons";
import { SignOut } from "./sign-out";

const nav = [
  ["bookings", "/bookings", "My reservations", CalendarBlank],
  ["favourites", "/favourites", "Favourite cars", Car],
  ["documents", "/account/documents", "My documents", IdentificationCard],
] as const;

type Active = "bookings" | "favourites" | "documents";

// The sidebar is static apart from the profile, so the loading screens can
// show it at once and only the profile waits for the account.
export function AccountSidebar({
  active,
  me,
}: {
  active: Active;
  me?: { name: string; email: string };
}) {
  return (
    <aside className="acct-side">
      <Link href="/" className="acct-logo" aria-label="Anlima home">
        <Image
          src="/images/figma/home-imgImage2.png"
          alt="ANLIMA Car Rental"
          width={235}
          height={117}
        />
      </Link>
      <nav className="acct-nav" aria-label="Account navigation">
        {nav.map(([key, href, label, Icon]) => (
          <Link
            key={key}
            href={href}
            aria-current={active === key ? "page" : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            {label}
          </Link>
        ))}
        <Link href="/policies">
          <ShieldCheck size={20} aria-hidden="true" />
          Rental guide
        </Link>
      </nav>
      {me ? (
        <div className="acct-me">
          <span className="acct-avatar" aria-hidden="true">
            {me.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{me.name}</strong>
            <small>{me.email}</small>
          </div>
          <SignOut />
        </div>
      ) : (
        <div className="acct-me" aria-hidden="true">
          <span className="acct-avatar acct-sk" />
          <div>
            <span className="acct-sk acct-sk-line" style={{ width: "70%" }} />
            <span className="acct-sk acct-sk-line" style={{ width: "100%" }} />
          </div>
        </div>
      )}
    </aside>
  );
}

export function CustomerShell({
  name,
  email,
  active,
  children,
}: {
  name: string;
  email: string;
  active: Active;
  children: ReactNode;
}) {
  return (
    <div className="customer-workspace acct">
      <AccountSidebar active={active} me={{ name, email }} />
      <main className="acct-main">
        <div className="acct-topbar">
          <Link href="/">Back to site</Link>
          <Link href="/fleet" className="acct-topbar-cta">
            Book another journey <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
        {children}
      </main>
    </div>
  );
}
