import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reorder,
  vehiclePhotoUrl,
  PHOTO_PLACEHOLDER,
} from "../src/lib/vehicle-photos";
import { vehicleImageInput } from "../src/lib/vehicle-options";
import { vehicleInput } from "../src/lib/request";

const photos = [{ id: "a" }, { id: "b" }, { id: "c" }];
test("reordering puts the chosen photo first and keeps the rest in order", () => {
  assert.deepEqual(
    reorder(photos, ["c"])?.map((p) => p.id),
    ["c", "a", "b"],
  );
  assert.deepEqual(
    reorder(photos, ["b", "a", "c"])?.map((p) => p.id),
    ["b", "a", "c"],
  );
});
test("reordering refuses another car's photo or a repeated one", () => {
  assert.equal(reorder(photos, ["x"]), null);
  assert.equal(reorder(photos, ["a", "a"]), null);
});
test("uploaded car photo links are accepted as the main image", () => {
  const url = vehiclePhotoUrl(
    "2026/12/0b6a3c1e-5f0e-4b8e-9a51-7f2a9c0d1e23.jpg",
  );
  assert.ok(vehicleImageInput.safeParse(url).success);
  assert.ok(vehicleImageInput.safeParse(PHOTO_PLACEHOLDER).success);
  assert.ok(!vehicleImageInput.safeParse("/car-photos/../../.env").success);
  assert.ok(!vehicleImageInput.safeParse("http://example.com/a.jpg").success);
});
test("a new car can be saved without a photo link", () => {
  const r = vehicleInput.safeParse({
    name: "Toyota Camry",
    slug: "toyota-camry",
    category: "Sedan",
    seats: 5,
    dailyRate: 50000,
    deposit: 100000,
    description: "A comfortable sedan.",
  });
  assert.ok(r.success, r.success ? "" : r.error.issues[0].message);
  assert.equal(r.data.image, PHOTO_PLACEHOLDER);
});
