import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import { agentPercentInput } from "@/lib/agents";
// Makes a customer an agent partner with a discount on every car, changes
// the discount, or (percent null) makes them a normal customer again. A new
// agent must accept the agent terms before booking.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let current;
  try {
    current = await requireStaff("customer.agent");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!trustedOrigin(req))
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const parsed = z
    .object({ percent: agentPercentInput.nullable() })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 },
    );
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    select: { role: true, email: true, agentPercent: true },
  });
  if (!user || user.role !== "CUSTOMER")
    return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  const percent = parsed.data.percent;
  await db.$transaction([
    db.user.update({
      where: { id },
      data:
        percent === null
          ? {
              agentPercent: null,
              agentTermsVersion: null,
              agentTermsAcceptedAt: null,
            }
          : { agentPercent: percent },
    }),
    db.auditEvent.create({
      data: {
        actorId: current.user.id,
        action:
          percent === null
            ? "AGENT_REMOVED"
            : user.agentPercent === null
              ? "AGENT_ADDED"
              : "AGENT_RATE_CHANGED",
        entityId: id,
        detail: `${user.email}: ${user.agentPercent ?? "none"} → ${percent ?? "none"}`,
      },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
