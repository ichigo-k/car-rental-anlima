import Link from "next/link";
import { ArrowUpRight } from "./icons";
import Image from "next/image";
import type { BrandPhoto } from "@/lib/showcase";

// Empty state with a real fleet car, so a blank list still points somewhere.
export function AccountEmpty({
  title,
  text,
  action,
  href = "/fleet",
  photo,
}: {
  title: string;
  text: string;
  action: string;
  href?: string;
  photo?: BrandPhoto;
}) {
  return (
    <div className="acct-empty">
      <div className="acct-empty-copy">
        <h2>{title}</h2>
        <p>{text}</p>
        <Link href={href} className="acct-btn">
          {action} <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {photo && (
        <Link
          href={href}
          className="acct-empty-photo"
          aria-hidden="true"
          tabIndex={-1}
        >
          <Image
            src={photo.src}
            alt=""
            fill
            sizes="(max-width: 900px) 100vw, 480px"
            style={{ objectPosition: photo.position }}
          />
        </Link>
      )}
    </div>
  );
}
