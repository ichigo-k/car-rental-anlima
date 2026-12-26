import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_OPTIONS, priceRental, quote } from "../src/lib/pricing";
import { DEFAULT_FEES } from "../src/lib/fees";
test("rounds partial rental days up and charges the deposit per day", () =>
  assert.deepEqual(
    quote(
      new Date("2026-11-01T10:00:00Z"),
      new Date("2026-11-02T11:00:00Z"),
      75000,
      15000,
    ),
    {
      days: 2,
      dailyRate: 75000,
      rentalAmount: 150000,
      dailyDeposit: 15000,
      deposit: 30000,
      total: 180000,
    },
  ));
test("rejects reversed and invalid dates", () => {
  assert.throws(() => quote(new Date("invalid"), new Date(), 1, 1));
  assert.throws(() =>
    quote(new Date("2026-11-02"), new Date("2026-11-01"), 1, 1),
  );
});

const civic = {
  dailyRate: 90000,
  deposit: 400000,
  driverOption: "BOTH",
  withDriverRate: 110000,
};
const days = (n: number) =>
  [
    new Date("2026-12-01T10:00:00Z"),
    new Date(Date.parse("2026-12-01T10:00:00Z") + n * 86400000),
  ] as const;
test("applies the length-of-rental discount tiers", () => {
  const cases: [number, number][] = [
    [2, 0],
    [3, 5],
    [7, 10],
    [14, 15],
    [30, 20],
  ];
  for (const [n, percent] of cases) {
    const p = priceRental(...days(n), civic, NO_OPTIONS, DEFAULT_FEES);
    assert.equal(p.durationPercent, percent, `${n} days`);
    assert.equal(p.durationDiscount, Math.round((n * 90000 * percent) / 100));
  }
});
test("prices driver service and extras, and the total equals its lines", () => {
  const withDriver = priceRental(
    ...days(3),
    civic,
    { withDriver: true, delivery: true, extraDriver: false },
    DEFAULT_FEES,
  );
  assert.equal(withDriver.rentalAmount, 330000);
  assert.equal(withDriver.extrasAmount, 15000);
  assert.equal(
    withDriver.total,
    withDriver.items.reduce((sum, item) => sum + item.amount, 0),
  );
  const selfDrive = priceRental(
    ...days(1),
    civic,
    { withDriver: false, delivery: false, extraDriver: true },
    DEFAULT_FEES,
  );
  // 30% deposit of the GH₵900 rental.
  assert.equal(selfDrive.total, 90000 + 10000 + 27000);
});
test("enforces each car's driver option", () => {
  assert.throws(() =>
    priceRental(
      ...days(1),
      { ...civic, driverOption: "SELF_DRIVE", withDriverRate: null },
      { ...NO_OPTIONS, withDriver: true },
      DEFAULT_FEES,
    ),
  );
  assert.throws(() =>
    priceRental(
      ...days(1),
      { ...civic, driverOption: "CHAUFFEUR_ONLY" },
      NO_OPTIONS,
      DEFAULT_FEES,
    ),
  );
  assert.throws(() =>
    priceRental(
      ...days(1),
      civic,
      { withDriver: true, delivery: false, extraDriver: true },
      DEFAULT_FEES,
    ),
  );
});
test("bookings need 2 hours' notice and last at least 24 hours", async () => {
  const { bookingWindowIssue } = await import("../src/lib/pricing");
  const now = new Date("2026-11-21T08:00:00Z");
  const at = (iso: string) => new Date(iso);
  assert.match(
    bookingWindowIssue(
      at("2026-11-21T09:59:00Z"),
      at("2026-11-23T10:00:00Z"),
      now,
    )!,
    /at least 2 hours/,
  );
  assert.match(
    bookingWindowIssue(
      at("2026-11-21T10:00:00Z"),
      at("2026-11-21T10:06:00Z"),
      now,
    )!,
    /shortest rental is 24 hours/,
  );
  assert.equal(
    bookingWindowIssue(
      at("2026-11-21T10:00:00Z"),
      at("2026-11-22T10:00:00Z"),
      now,
    ),
    null,
  );
  assert.ok(bookingWindowIssue(at("invalid"), at("2026-11-22T10:00:00Z"), now));
});
test("the security deposit is 30% of the rental, also for agents and drivers", () => {
  const car = {
    dailyRate: 60000,
    driverOption: "BOTH",
    withDriverRate: 80000,
  };
  const fees = { ...DEFAULT_FEES, discount3Days: 0 };
  // Akueson Jeffrey's Silver Civic: 2 days at GH₵600.
  const two = priceRental(...days(2), car, NO_OPTIONS, fees);
  assert.equal(two.deposit, 36000);
  assert.equal(two.total, 120000 + 36000);
  const line = two.items.find((i) => i.kind === "DEPOSIT")!;
  assert.equal(line.amount, 36000);
  assert.match(line.label, /30% of the rental/);
  const driven = priceRental(
    ...days(3),
    car,
    { withDriver: true, delivery: false, extraDriver: false },
    fees,
  );
  assert.equal(driven.deposit, Math.round(3 * 80000 * 0.3));
  const agent = priceRental(...days(4), car, NO_OPTIONS, fees, 50);
  assert.equal(agent.deposit, Math.round(4 * 30000 * 0.3));
  const changed = priceRental(...days(2), car, NO_OPTIONS, {
    ...fees,
    depositPercent: 20,
  });
  assert.equal(
    changed.deposit,
    24000,
    "the percentage comes from Fees & settings",
  );
});
