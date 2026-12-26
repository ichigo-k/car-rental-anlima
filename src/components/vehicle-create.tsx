"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  readPricingFields,
  VehicleCategoryField,
  VehiclePricingFields,
} from "./vehicle-pricing-fields";
import { PHOTO_TYPES, uploadVehiclePhotos } from "./vehicle-photos";
import { MAX_VEHICLE_PHOTOS } from "@/lib/vehicle-photos";
export function VehicleCreate() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | false>(false);
  const router = useRouter();
  return (
    <>
      {!open ? (
        <button className="button small" onClick={() => setOpen(true)}>
          Add vehicle
        </button>
      ) : (
        <section className="admin-panel">
          <h2>Add a vehicle</h2>
          <form
            className="stack admin-form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy("Saving…");
              setError("");
              const f = new FormData(e.currentTarget);
              try {
                const r = await fetch("/api/admin/vehicles", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: f.get("name"),
                    slug: f.get("slug"),
                    category: f.get("category"),
                    seats: Number(f.get("seats")),
                    dailyRate: Math.round(Number(f.get("rate")) * 100),
                    deposit: Math.round(Number(f.get("deposit")) * 100),
                    ...readPricingFields(f),
                    image: String(f.get("image") ?? "").trim() || undefined,
                    description: f.get("description"),
                    pickupPoints: String(f.get("pickupPoints"))
                      .split(/\r?\n/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  }),
                });
                const d = await r.json();
                if (!r.ok) throw new Error(d.error);
                const files = (f.getAll("photos") as File[])
                  .filter((x) => x.size)
                  .slice(0, MAX_VEHICLE_PHOTOS);
                if (files.length) {
                  const { error } = await uploadVehiclePhotos(
                    d.id,
                    files,
                    (done) =>
                      setBusy(
                        `Uploading photo ${done + 1} of ${files.length}…`,
                      ),
                  );
                  if (error) {
                    router.refresh();
                    throw new Error(
                      `The car was saved, but a photo failed. ${error} Add it again from the car's Photos button.`,
                    );
                  }
                }
                setOpen(false);
                router.refresh();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Vehicle name
              <input name="name" required minLength={3} />
            </label>
            <label>
              Unique public URL slug
              <input
                name="slug"
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                placeholder="toyota-camry-01"
              />
            </label>
            <VehicleCategoryField />
            <label>
              Seats
              <input
                name="seats"
                type="number"
                required
                min="2"
                max="15"
                defaultValue="5"
              />
            </label>
            <label>
              Daily rate (GHS)
              <input name="rate" type="number" min="1" step=".01" required />
            </label>
            <label>
              Deposit per day (GHS)
              <input name="deposit" type="number" min="0" step=".01" required />
            </label>
            <VehiclePricingFields />
            <label>
              Photos · the first one is the main photo
              <input name="photos" type="file" accept={PHOTO_TYPES} multiple />
            </label>
            <label>
              Or a photo link (HTTPS or /images/… path) · optional
              <input name="image" />
            </label>
            <label>
              Description
              <textarea name="description" required minLength={10} />
            </label>
            <label>
              Allowed pickup points (one per line)
              <textarea
                name="pickupPoints"
                required
                rows={3}
                defaultValue={"Accra · Airport pickup\nAccra · City pickup"}
              />
            </label>
            <button className="button" disabled={!!busy}>
              {busy || "Save vehicle"}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={!!busy}
              onClick={() => setOpen(false)}
            >
              Close
            </button>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </form>
        </section>
      )}
    </>
  );
}
