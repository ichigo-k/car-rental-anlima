import { test } from "node:test";
import assert from "node:assert/strict";
import { freeFirst } from "../src/lib/availability";

test("free cars come first, then the ones back soonest", () => {
  const cars = [
    { id: "civic", busy: { until: "2026-12-28T12:00:00Z" } },
    { id: "overdue", busy: { until: null } },
    { id: "sonata", busy: { until: "2026-12-27T15:00:00Z" } },
    { id: "bmw", busy: null },
    { id: "rav4", busy: null },
  ];
  assert.deepEqual(
    freeFirst(cars).map((c) => c.id),
    ["bmw", "rav4", "sonata", "civic", "overdue"],
  );
  assert.equal(cars[0].id, "civic", "the original list is left as it was");
});
