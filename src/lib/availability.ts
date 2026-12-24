import { db } from "./db";
import { blockingWhere } from "./pricing";

// Which listed cars are out right now (on a rental, booked, or blocked for
// maintenance) and when they are free again, so the fleet does not look
// free when it is not. "until" is null for a rental past its return time.
export async function withAvailability<T extends { id: string }>(
  cars: T[],
  now = new Date(),
) {
  const ids = cars.map((c) => c.id);
  if (!ids.length) return cars.map((c) => ({ ...c, busy: null }));
  const [bookings, blocks] = await Promise.all([
    db.booking.findMany({
      where: {
        vehicleId: { in: ids },
        OR: [
          { status: "CHECKED_OUT" },
          {
            AND: [
              { pickup: { lte: now }, returnAt: { gt: now } },
              blockingWhere(now),
            ],
          },
        ],
      },
      select: { vehicleId: true, returnAt: true },
    }),
    db.vehicleBlock.findMany({
      where: { vehicleId: { in: ids }, start: { lte: now }, end: { gt: now } },
      select: { vehicleId: true, end: true },
    }),
  ]);
  const busy = new Map<string, Date | null>();
  const mark = (id: string, until: Date) => {
    const free = until > now ? until : null;
    const known = busy.get(id);
    if (!busy.has(id)) busy.set(id, free);
    else if (known && (!free || free > known)) busy.set(id, free);
  };
  for (const b of bookings) mark(b.vehicleId, b.returnAt);
  for (const b of blocks) mark(b.vehicleId, b.end);
  return cars.map((c) => ({
    ...c,
    busy: busy.has(c.id)
      ? { until: busy.get(c.id)?.toISOString() ?? null }
      : null,
  }));
}
