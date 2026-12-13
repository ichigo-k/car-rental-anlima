import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import { deletePhotoFile } from "@/lib/photos";
import { syncMainPhoto } from "@/lib/vehicle-photos";
// Removes one photo from a car's gallery.
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string; photoId: string }> },
) {
  let current;
  try {
    current = await requireStaff("vehicle.write");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!trustedOrigin(req))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id, photoId } = await params;
  try {
    const photo = await db.$transaction(
      async (t) => {
        await t.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
        const found = await t.vehiclePhoto.findFirst({
          where: { id: photoId, vehicleId: id },
        });
        if (!found) return null;
        await t.vehiclePhoto.delete({ where: { id: photoId } });
        await syncMainPhoto(t, id);
        await t.auditEvent.create({
          data: {
            actorId: current.user.id,
            action: "VEHICLE_PHOTO_REMOVED",
            entityId: id,
            detail: found.storageKey,
          },
        });
        return found;
      },
      { timeout: 20_000, maxWait: 10_000 },
    );
    if (!photo)
      return NextResponse.json({ error: "Photo not found." }, { status: 404 });
    await deletePhotoFile(photo.storageKey);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "The photo could not be removed." },
      { status: 400 },
    );
  }
}
