import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { ResetPassword } from "@/components/forgot-password";
import { privatePage } from "@/lib/seo";
export const dynamic = "force-dynamic";
export const metadata: Metadata = privatePage("Choose a new password");
export default async function Reset({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  // Staff invitations use the same link with invite=1; customers whose
  // booking staff recorded get invite=customer.
  const invite =
    q.invite === "1" ? "staff" : q.invite === "customer" ? "customer" : null;
  return (
    <AuthCard
      eyebrow={
        invite === "staff"
          ? "STAFF ACCOUNT"
          : invite
            ? "YOUR ANLIMA ACCOUNT"
            : "ACCOUNT HELP"
      }
      title={
        invite === "staff"
          ? "Set up your staff account"
          : invite
            ? "Choose your password"
            : "Choose a new password"
      }
      intro={
        invite === "staff"
          ? "Choose a password of at least 10 characters. Next, you sign in and link an authenticator app."
          : invite
            ? "Use at least 10 characters. Then sign in to see your booking."
            : "Use at least 10 characters. Changing it signs you out on other devices."
      }
    >
      {q.token && !q.error ? (
        <ResetPassword token={q.token} invite={invite ?? undefined} />
      ) : invite ? (
        <p className="error" role="alert">
          This invitation has expired or was already used. Ask an ANLIMA
          administrator to send a new one.
        </p>
      ) : (
        <p className="error" role="alert">
          This reset link has expired or was already used.{" "}
          <Link href="/forgot-password" className="text-link">
            Request a new link
          </Link>
        </p>
      )}
    </AuthCard>
  );
}
