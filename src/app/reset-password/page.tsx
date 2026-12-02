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
  // Staff invitations use the same link with invite=1.
  const invite = q.invite === "1";
  return (
    <AuthCard
      eyebrow={invite ? "STAFF ACCOUNT" : "ACCOUNT HELP"}
      title={invite ? "Set up your staff account" : "Choose a new password"}
      intro={
        invite
          ? "Choose a password of at least 10 characters. Next, you sign in and link an authenticator app."
          : "Use at least 10 characters. Changing it signs you out on other devices."
      }
    >
      {q.token && !q.error ? (
        <ResetPassword token={q.token} invite={invite} />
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
