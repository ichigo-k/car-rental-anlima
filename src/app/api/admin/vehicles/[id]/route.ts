import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { pickupPointsInput } from "@/lib/reservation";
import {
  driverRateIssue,
  VEHICLE_CATEGORIES,
  vehicleImageInput,
  vehiclePricingPatch,
} from "@/lib/vehicle-options";
import { can } from "@/lib/permissions";
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const current = await requireStaff();
    if (!can(current.user.role, "vehicle.write"))
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (
      req.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin
    )
      return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
    const data = z
      .object({
        dailyRate: z.number().int().positive().max(100000000),
        deposit: z.number().int().nonnegative().max(100000000),
        status: z.enum(["AVAILABLE", "MAINTENANCE", "INACTIVE"]),
        pickupPoints: pickupPointsInput.optional(),
        name: z.string().min(3).max(120).optional(),
        category: z.enum(VEHICLE_CATEGORIES).optional(),
        seats: z.number().int().min(2).max(15).optional(),
        image: vehicleImageInput.optional(),
        description: z.string().min(10).max(2000).optional(),
      })
      .merge(vehiclePricingPatch)
      .parse(await req.json());
    const issue = driverRateIssue(data);
    if (issue) return NextResponse.json({ error: issue }, { status: 400 });
    const { id } = await params;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
      await tx.vehicle.update({ where: { id }, data });
      await tx.auditEvent.create({
        data: {
          actorId: current.user.id,
          action: "VEHICLE_UPDATED",
          entityId: id,
          detail: JSON.stringify(data),
        },
      });
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      {
        error:
          "Could not update this vehicle. Check the fields and your access.",
      },
      { status: 400 },
    );
  }
}
// Deletes a car that has never been booked (one added by mistake or for
// testing). Cars with bookings keep their history and are set to Inactive
// instead. A promotion or geofence limited to only this car would otherwise
// cover the whole fleet, so it is paused.
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let current;
  try {
    current = await requireStaff("vehicle.delete");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (
    req.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin
  )
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const { id } = await params;
  try {
    const paused = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
      const car = await tx.vehicle.findUnique({ where: { id } });
      if (!car) throw new VehicleDeleteError("Car not found.", 404);
      if (await tx.booking.count({ where: { vehicleId: id } }))
        throw new VehicleDeleteError(
          "This car has bookings, so it cannot be deleted. Set its status to Inactive to hide it from customers.",
          409,
        );
      const paused: string[] = [];
      for (const p of await tx.promotion.findMany({
        where: { vehicleIds: { has: id } },
      })) {
        const vehicleIds = p.vehicleIds.filter((v) => v !== id);
        if (!vehicleIds.length) paused.push(`promotion "${p.name}"`);
        await tx.promotion.update({
          where: { id: p.id },
          data: { vehicleIds, ...(vehicleIds.length ? {} : { active: false }) },
        });
      }
      for (const g of await tx.geofence.findMany({
        where: { vehicleIds: { has: id } },
      })) {
        const vehicleIds = g.vehicleIds.filter((v) => v !== id);
        if (!vehicleIds.length) paused.push(`geofence "${g.name}"`);
        await tx.geofence.update({
          where: { id: g.id },
          data: { vehicleIds, ...(vehicleIds.length ? {} : { active: false }) },
        });
      }
      await tx.geofenceState.deleteMany({ where: { vehicleId: id } });
      await tx.geofenceEvent.deleteMany({ where: { vehicleId: id } });
      await tx.vehicleBlock.deleteMany({ where: { vehicleId: id } });
      await tx.vehicle.delete({ where: { id } });
      await tx.auditEvent.create({
        data: {
          actorId: current.user.id,
          action: "VEHICLE_DELETED",
          entityId: id,
          detail: `${car.name} (${car.slug})${paused.length ? `; paused ${paused.join(", ")}` : ""}`,
        },
      });
      return paused;
    });
    return NextResponse.json({ ok: true, paused });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof VehicleDeleteError
            ? e.message
            : "Could not delete this car. Please try again.",
      },
      { status: e instanceof VehicleDeleteError ? e.status : 400 },
    );
  }
}
class VehicleDeleteError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
