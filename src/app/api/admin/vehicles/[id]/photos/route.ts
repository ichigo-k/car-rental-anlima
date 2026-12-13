import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import { PhotoError, deletePhotoFile, savePhoto } from "@/lib/photos";
import {
  MAX_VEHICLE_PHOTOS,
  reorder,
  syncMainPhoto,
  vehiclePhotoUrl,
} from "@/lib/vehicle-photos";

async function staff(req: Request) {
  try {
    const current = await requireStaff("vehicle.write");
    return trustedOrigin(req) ? current : null;
  } catch {
    return null;
  }
}
const forbidden = () =>
  NextResponse.json({ error: "Forbidden" }, { status: 403 });
const tx = { timeout: 20_000, maxWait: 10_000 };

// Adds one photo (multipart field "file") to the end of the car's gallery.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const current = await staff(req);
  if (!current) return forbidden();
  const { id } = await params;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    return NextResponse.json(
      { error: "Choose a photo to upload." },
      { status: 400 },
    );
  const car = await db.vehicle.findUnique({
    where: { id },
    select: { name: true, _count: { select: { photos: true } } },
  });
  if (!car)
    return NextResponse.json({ error: "Car not found." }, { status: 404 });
  if (car._count.photos >= MAX_VEHICLE_PHOTOS)
    return NextResponse.json(
      { error: `A car can have up to ${MAX_VEHICLE_PHOTOS} photos.` },
      { status: 400 },
    );
  let saved;
  try {
    saved = await savePhoto(new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof PhotoError ? e.message : "The photo could not be saved.",
      },
      { status: 400 },
    );
  }
  try {
    const photo = await db.$transaction(async (t) => {
      await t.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
      const last = await t.vehiclePhoto.findFirst({
        where: { vehicleId: id },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      const created = await t.vehiclePhoto.create({
        data: {
          ...saved,
          vehicleId: id,
          position: (last?.position ?? -1) + 1,
          uploadedBy: current.user.id,
        },
      });
      await syncMainPhoto(t, id);
      await t.auditEvent.create({
        data: {
          actorId: current.user.id,
          action: "VEHICLE_PHOTO_ADDED",
          entityId: id,
          detail: car.name,
        },
      });
      return created;
    }, tx);
    return NextResponse.json({
      photo: { id: photo.id, url: vehiclePhotoUrl(photo.storageKey) },
    });
  } catch {
    await deletePhotoFile(saved.storageKey);
    return NextResponse.json(
      { error: "The photo could not be saved." },
      { status: 400 },
    );
  }
}

// Sets the gallery order; the first photo becomes the main photo.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const current = await staff(req);
  if (!current) return forbidden();
  const { id } = await params;
  const body = z
    .object({ order: z.array(z.string()).max(MAX_VEHICLE_PHOTOS) })
    .safeParse(await req.json().catch(() => null));
  if (!body.success)
    return NextResponse.json({ error: "Invalid order." }, { status: 400 });
  try {
    await db.$transaction(async (t) => {
      await t.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
      const photos = await t.vehiclePhoto.findMany({
        where: { vehicleId: id },
        orderBy: { position: "asc" },
        select: { id: true },
      });
      const sorted = reorder(photos, body.data.order);
      if (!sorted) throw new Error("order");
      for (const [position, p] of sorted.entries())
        await t.vehiclePhoto.update({
          where: { id: p.id },
          data: { position },
        });
      await syncMainPhoto(t, id);
    }, tx);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "The photos could not be reordered. Refresh and try again." },
      { status: 400 },
    );
  }
}
