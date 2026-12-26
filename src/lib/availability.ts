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

// Free cars first, then the ones coming back soonest; otherwise the order
// given is kept. A car out past its return time goes last.
export function freeFirst<T extends { busy: { until: string | null } | null }>(
  cars: T[],
) {
  const rank = (c: T) =>
    !c.busy ? 0 : c.busy.until ? Date.parse(c.busy.until) : Infinity;
  return [...cars].sort((a, b) => rank(a) - rank(b));
}

// The times a car is taken from now on: bookings that hold it and staff
// blocks, merged where they touch. Only times are shared, never who booked.
export async function busyRanges(vehicleId: string, now = new Date()) {
  const [bookings, blocks] = await Promise.all([
    db.booking.findMany({
      where: {
        vehicleId,
        AND: [
          { OR: [{ returnAt: { gt: now } }, { status: "CHECKED_OUT" }] },
          { OR: [blockingWhere(now), { status: "CHECKED_OUT" }] },
        ],
      },
      select: { pickup: true, returnAt: true, status: true },
    }),
    db.vehicleBlock.findMany({
      where: { vehicleId, end: { gt: now } },
      select: { start: true, end: true },
    }),
  ]);
  const ranges = [
    ...bookings.map((b) => ({
      start: b.pickup,
      // A car not yet returned stays taken at least until now.
      end: b.returnAt > now ? b.returnAt : now,
    })),
    ...blocks.map((b) => ({ start: b.start, end: b.end })),
  ].sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: { start: Date; end: Date }[] = [];
  for (const r of ranges) {
    const last = merged.at(-1);
    if (last && r.start <= last.end) {
      if (r.end > last.end) last.end = r.end;
    } else merged.push({ ...r });
  }
  return merged.map((r) => ({
    start: r.start.toISOString(),
    end: r.end.toISOString(),
  }));
}
