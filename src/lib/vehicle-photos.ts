import type { Prisma } from "@prisma/client";

// Car gallery photos. The first photo (lowest position) is the main photo and
// is copied into Vehicle.image, so cards, search results and sharing previews
// keep working from that one field.
export const MAX_VEHICLE_PHOTOS = 12;
export const PHOTO_PLACEHOLDER = "/images/vehicle-photo-coming-soon.svg";
const PREFIX = "/car-photos/";

export const vehiclePhotoUrl = (storageKey: string) => PREFIX + storageKey;
export const isVehiclePhotoUrl = (value: string) => value.startsWith(PREFIX);

// Puts photo ids in the order given; ids not listed keep their relative order
// after the listed ones. Returns null if the list names a photo of another car
// or repeats one.
export function reorder<T extends { id: string }>(
  photos: T[],
  order: string[],
): T[] | null {
  if (new Set(order).size !== order.length) return null;
  const byId = new Map(photos.map((p) => [p.id, p]));
  if (!order.every((id) => byId.has(id))) return null;
  return [
    ...order.map((id) => byId.get(id)!),
    ...photos.filter((p) => !order.includes(p.id)),
  ];
}

// Copies the main photo into Vehicle.image. With no photos left, a car that
// was showing an uploaded photo falls back to the placeholder; a typed link
// is left alone.
export async function syncMainPhoto(
  tx: Prisma.TransactionClient,
  vehicleId: string,
) {
  const first = await tx.vehiclePhoto.findFirst({
    where: { vehicleId },
    orderBy: { position: "asc" },
    select: { storageKey: true },
  });
  const car = await tx.vehicle.findUniqueOrThrow({
    where: { id: vehicleId },
    select: { image: true },
  });
  const image = first
    ? vehiclePhotoUrl(first.storageKey)
    : isVehiclePhotoUrl(car.image)
      ? PHOTO_PLACEHOLDER
      : car.image;
  if (image !== car.image)
    await tx.vehicle.update({ where: { id: vehicleId }, data: { image } });
}
