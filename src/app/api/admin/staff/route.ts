import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { STAFF_ROLES, type StaffRole } from "@/lib/permissions";
import { awaitingSetup, sendStaffInvite } from "@/lib/staff-invite";
const role = z.enum(STAFF_ROLES);
const userId = z.string().min(1).max(128);
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("GRANT"),
    email: z.email().max(254),
    name: z.string().trim().max(120).optional(),
    role,
  }),
  z.object({ action: z.literal("RESEND_INVITE"), userId }),
  z.object({ action: z.literal("SET_ROLE"), userId, role }),
  z.object({ action: z.literal("REVOKE"), userId }),
  z.object({ action: z.literal("RESET_MFA"), userId }),
  z.object({ action: z.literal("SIGN_OUT"), userId }),
]);
class StaffError extends Error {}
export async function POST(req: Request) {
  let current;
  try {
    current = await requireStaff("user.manage");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (
    req.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin
  )
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 },
    );
  const input = parsed.data;
  const actorId = current.user.id;
  // Who gets a set-password invitation once the change is saved.
  let invite: {
    user: { id: string; email: string; name: string };
    role: StaffRole;
  } | null = null;
  try {
    await db.$transaction(async (tx) => {
      // Serialise access changes so the last administrator cannot be removed
      // by two concurrent requests.
      await tx.$queryRaw`SELECT id FROM "User" WHERE role = 'ADMIN' FOR UPDATE`;
      const target =
        input.action === "GRANT"
          ? await tx.user.findUnique({
              where: { email: input.email.toLowerCase() },
              include: { accounts: { select: { providerId: true } } },
            })
          : await tx.user.findUnique({
              where: { id: input.userId },
              include: { accounts: { select: { providerId: true } } },
            });
      // A new person: create their staff account and invite them to set a
      // password. The email link is their proof of the address.
      if (!target && input.action === "GRANT") {
        const email = input.email.toLowerCase();
        const created = await tx.user.create({
          data: {
            id: crypto.randomUUID(),
            email,
            name: input.name || email.split("@")[0],
            emailVerified: true,
            role: input.role,
          },
        });
        invite = { user: created, role: input.role };
        await tx.auditEvent.create({
          data: {
            actorId,
            action: "STAFF_INVITED",
            entityId: created.id,
            detail: `${email} as ${input.role}`,
          },
        });
        return;
      }
      if (!target) throw new StaffError("Staff member not found.");
      if (target.id === actorId)
        throw new StaffError(
          "You cannot change your own access. Ask another administrator.",
        );
      const isStaff = (STAFF_ROLES as readonly string[]).includes(target.role);
      if (input.action === "GRANT" && isStaff)
        throw new StaffError("This person already has staff access.");
      if (input.action !== "GRANT" && !isStaff)
        throw new StaffError("This account does not have staff access.");
      if (input.action === "RESEND_INVITE") {
        if (!awaitingSetup(target.accounts))
          throw new StaffError(
            "This person has already set a password. Use Reset two-step sign-in or ask them to use Forgot password.",
          );
        invite = { user: target, role: target.role as StaffRole };
        await tx.auditEvent.create({
          data: {
            actorId,
            action: "STAFF_INVITE_RESENT",
            entityId: target.id,
            detail: target.email,
          },
        });
        return;
      }
      const nextRole =
        input.action === "GRANT" || input.action === "SET_ROLE"
          ? input.role
          : input.action === "REVOKE"
            ? "CUSTOMER"
            : target.role;
      if (
        target.role === "ADMIN" &&
        nextRole !== "ADMIN" &&
        (await tx.user.count({ where: { role: "ADMIN" } })) <= 1
      )
        throw new StaffError("Keep at least one system administrator.");
      // Staff need an email-and-password login for two-step sign-in, so an
      // account made with Google gets an invitation to set a password.
      if (input.action === "GRANT" && awaitingSetup(target.accounts))
        invite = { user: target, role: input.role };
      if (nextRole !== target.role)
        await tx.user.update({
          where: { id: target.id },
          data: { role: nextRole },
        });
      if (input.action === "RESET_MFA") {
        await tx.twoFactor.deleteMany({ where: { userId: target.id } });
        await tx.user.update({
          where: { id: target.id },
          data: { twoFactorEnabled: false },
        });
      }
      // Any access change takes effect at once: existing sessions end.
      await tx.session.deleteMany({ where: { userId: target.id } });
      await tx.auditEvent.create({
        data: {
          actorId,
          action: `STAFF_${input.action}`,
          entityId: target.id,
          detail:
            nextRole !== target.role
              ? `${target.email}: ${target.role} → ${nextRole}`
              : target.email,
        },
      });
    });
    if (invite) {
      const { user, role } = invite;
      await sendStaffInvite(user, role);
    }
    return NextResponse.json({ ok: true, invited: !!invite });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof StaffError
            ? e.message
            : "Could not update staff access. Please try again.",
      },
      { status: 409 },
    );
  }
}
