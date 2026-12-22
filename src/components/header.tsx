import Image from "next/image";
import Link from "next/link";
import { AccountLinks } from "./favourites";
import { StartTourButton } from "./booking-tour";
import { CookieSettingsButton } from "./cookie-consent";
const links = [
  ["/", "Home"],
  ["/fleet", "Cars"],
  ["/how-it-works", "How It Works"],
  ["/about", "About Us"],
  ["/contact", "Contact"],
];
export function Header({
  overlay = false,
  active = "",
}: {
  overlay?: boolean;
  active?: string;
}) {
  return (
    <header
      className={`header design-header ${overlay ? "header-overlay" : ""}`}
    >
      <Link href="/" className="design-brand" aria-label="Anlima home">
        <Image
          src="/images/figma/home-imgImage2.png"
          alt="ANLIMA Car Rental"
          width={235}
          height={117}
          preload
        />
      </Link>
      <nav aria-label="Main navigation">
        {links.map(([href, label]) => (
          <Link
            href={href}
            key={label}
            aria-current={active === label ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <details className="mobile-nav">
        <summary aria-label="Menu">
          <span className="hamburger" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </summary>
        <nav aria-label="Mobile navigation">
          {links.map(([href, label]) => (
            <Link href={href} key={label}>
              {label}
            </Link>
          ))}
          <AccountLinks />
        </nav>
      </details>
      <div className="header-account">
        <AccountLinks />
      </div>
      <Link href="/fleet#browse" className="button small">
        BOOK A CAR
      </Link>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="design-footer" id="contact">
      <div className="design-footer-grid">
        <div className="footer-brand-copy">
          <Link href="/" className="design-brand">
            <Image
              src="/images/figma/home-imgImage2.png"
              alt="ANLIMA Car Rental"
              width={227}
              height={113}
            />
          </Link>
          <p>Drive with Confidence.</p>
          <p>
            Car rental in Accra: self-drive or chauffeur-driven, with clear
            daily rates in Cedis and secure online booking.
          </p>
          <address className="footer-contact">
            <span>Cantonments, Accra, Ghana</span>
            <Link href="/contact">Call, WhatsApp or email us</Link>
          </address>
        </div>
        <div>
          <h3>QUICK LINKS</h3>
          {links.map(([href, label]) => (
            <Link key={label} href={href}>
              {label === "Cars" ? "Our Fleet" : label}
            </Link>
          ))}
        </div>
        <div>
          <h3>YOUR RENTAL</h3>
          <StartTourButton className="text-link footer-tour">
            How to Book
          </StartTourButton>
          <Link href="/favourites">Saved cars</Link>
          <Link href="/bookings">My bookings</Link>
          <Link href="/policies">Rental guide</Link>
        </div>
        <div>
          <h3>Legal</h3>
          <Link href="/policies#privacy">Privacy Policy</Link>
          <Link href="/policies">Terms & Conditions</Link>
          <Link href="/policies">Cancellation Policy</Link>
          <CookieSettingsButton className="text-link footer-tour" />
        </div>
      </div>
      <div className="design-footer-bottom">
        <span>
          © {new Date().getFullYear()} ANLIMA Car Rental. All rights reserved.
        </span>
        <img
          src="/images/figma/home-imgFrame160.svg"
          alt="Social media"
          width="135"
          height="28"
        />
      </div>
    </footer>
  );
}
