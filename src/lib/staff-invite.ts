import { randomBytes } from "node:crypto";
import { auth } from "./auth";
import { db } from "./db";
import { queueAuthMessage } from "./notify";
import { ROLE_LABELS, type StaffRole } from "./permissions";
// A staff invitation is a staff account without a password plus a one-off
// set-password link. It uses Better Auth's own reset token, so setting the
// password creates the email-and-password login; the person then sets up
// two-step sign-in on their first sign-in, before the dashboard opens.
export const INVITE_DAYS = 7;
export async function sendStaffInvite(
  user: { id: string; email: string; name: string },
  role: StaffRole,
  now = new Date(),
) {
  // Only the newest link works.
  await db.verification.deleteMany({
    where: { value: user.id, identifier: { startsWith: "reset-password:" } },
  });
  const token = randomBytes(24).toString("hex");
  const ctx = await auth.$context;
  await ctx.internalAdapter.createVerificationValue({
    identifier: `reset-password:${token}`,
    value: user.id,
    expiresAt: new Date(now.getTime() + INVITE_DAYS * 86400000),
  });
  const url = `${process.env.BETTER_AUTH_URL}/reset-password?token=${token}&invite=1`;
  await queueAuthMessage({
    template: "AUTH_STAFF_INVITE",
    channel: "EMAIL",
    recipient: user.email,
    subject: "Your ANLIMA staff account",
    body: `Hello,

You have been given ${ROLE_LABELS[role].toLowerCase()} access to the ANLIMA Car Rental staff dashboard.

1. Open this link within ${INVITE_DAYS} days to choose your password:
${url}

2. Sign in with this email address and your new password.

3. Link an authenticator app (such as Google Authenticator or Microsoft Authenticator) and save your backup codes. Every later sign-in asks for a code from the app.

If you did not expect this email, ignore it.`,
  });
}
// Staff accounts whose invitation has not been accepted (no password yet).
export const awaitingSetup = (accounts: { providerId: string }[]) =>
  !accounts.some((a) => a.providerId === "credential");
