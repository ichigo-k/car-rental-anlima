import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { session } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import { AGENT_TERMS_VERSION } from "@/lib/agents";
// An agent partner accepts the current agent terms.
export async function POST(req: Request) {
  if (!trustedOrigin(req))
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const current = await session();
  if (!current)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const user = await db.user.findUnique({
    where: { id: current.user.id },
    select: { agentPercent: true },
  });
  if (user?.agentPercent == null)
    return NextResponse.json(
      { error: "Your account is not an agent account." },
      { status: 403 },
    );
  const now = new Date();
  await db.$transaction([
    db.user.update({
      where: { id: current.user.id },
      data: {
        agentTermsVersion: AGENT_TERMS_VERSION,
        agentTermsAcceptedAt: now,
      },
    }),
    db.auditEvent.create({
      data: {
        actorId: current.user.id,
        action: "AGENT_TERMS_ACCEPTED",
        entityId: current.user.id,
        detail: AGENT_TERMS_VERSION,
      },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
