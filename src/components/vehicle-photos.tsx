"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { shrinkImage } from "@/lib/shrink-image";
import { MAX_VEHICLE_PHOTOS } from "@/lib/vehicle-photos";

type Photo = { id: string; url: string };
export const PHOTO_TYPES =
  "image/jpeg,image/png,image/webp,image/heic,image/heif";

// Uploads photos one at a time (each is resized in the browser first) and
// returns the ones saved plus the first error, if any.
export async function uploadVehiclePhotos(
  vehicleId: string,
  files: File[],
  onProgress: (done: number) => void,
) {
  const saved: Photo[] = [];
  for (const [i, file] of files.entries()) {
    onProgress(i);
    const body = new FormData();
    body.append("file", await shrinkImage(file, 1800, 0.85), "photo.jpg");
    const r = await fetch(`/api/admin/vehicles/${vehicleId}/photos`, {
      method: "POST",
      body,
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (!r?.ok)
      return {
        saved,
        error: `${file.name}: ${d?.error ?? "could not be uploaded."}`,
      };
    saved.push(d.photo);
  }
  return { saved, error: "" };
}

export function VehiclePhotos({
  vehicleId,
  name,
  photos: initial,
}: {
  vehicleId: string;
  name: string;
  photos: Photo[];
}) {
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  if (!open)
    return (
      <button
        className="button secondary small"
        aria-expanded={false}
        onClick={() => {
          setPhotos(initial);
          setError("");
          setOpen(true);
        }}
      >
        Photos ({initial.length})
      </button>
    );
  const saveOrder = async (next: Photo[]) => {
    const before = photos;
    setPhotos(next);
    setBusy("Saving order…");
    setError("");
    const r = await fetch(`/api/admin/vehicles/${vehicleId}/photos`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: next.map((p) => p.id) }),
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy("");
    if (!r?.ok) {
      setPhotos(before);
      setError(d?.error ?? "The order could not be saved.");
    } else router.refresh();
  };
  const move = (from: number, to: number) => {
    const next = [...photos];
    const [p] = next.splice(from, 1);
    next.splice(to, 0, p);
    return saveOrder(next);
  };
  const room = MAX_VEHICLE_PHOTOS - photos.length;
  return (
    <section className="vehicle-photos admin-edit-form">
      <h3>Photos of {name}</h3>
      <p className="field-hint">
        The first photo is the main one, shown on the car&apos;s card and at the
        top of its page. Customers can browse all of them on the car&apos;s
        page. Up to {MAX_VEHICLE_PHOTOS} photos; JPEG, PNG or WebP. Large photos
        are resized for you.
      </p>
      {photos.length ? (
        <ol className="vehicle-photo-grid">
          {photos.map((p, i) => (
            <li key={p.id}>
              <img src={p.url} alt={`${name}, photo ${i + 1}`} />
              {i === 0 ? (
                <span className="vehicle-photo-main">Main photo</span>
              ) : (
                <button
                  type="button"
                  className="text-link"
                  disabled={!!busy}
                  onClick={() => move(i, 0)}
                >
                  Make main photo
                </button>
              )}
              <div className="vehicle-photo-tools">
                <button
                  type="button"
                  aria-label="Move earlier"
                  disabled={!!busy || i === 0}
                  onClick={() => move(i, i - 1)}
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label="Move later"
                  disabled={!!busy || i === photos.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  →
                </button>
                <button
                  type="button"
                  className="danger"
                  disabled={!!busy}
                  onClick={async () => {
                    if (!window.confirm("Remove this photo?")) return;
                    setBusy("Removing…");
                    setError("");
                    const r = await fetch(
                      `/api/admin/vehicles/${vehicleId}/photos/${p.id}`,
                      { method: "DELETE" },
                    ).catch(() => null);
                    const d = await r?.json().catch(() => null);
                    setBusy("");
                    if (!r?.ok)
                      return setError(
                        d?.error ?? "The photo could not be removed.",
                      );
                    setPhotos((all) => all.filter((x) => x.id !== p.id));
                    router.refresh();
                  }}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p>No photos yet. Add some so customers can see the car.</p>
      )}
      <div className="admin-form-actions">
        {room > 0 && (
          <label className={`button small${busy ? " disabled" : ""}`}>
            {busy || "Add photos"}
            <input
              type="file"
              accept={PHOTO_TYPES}
              multiple
              hidden
              disabled={!!busy}
              onChange={async (e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = "";
                if (!files.length) return;
                const take = files.slice(0, room);
                setError(
                  files.length > room
                    ? `Only ${room} more photo${room === 1 ? "" : "s"} fit, so the rest were skipped.`
                    : "",
                );
                const { saved, error } = await uploadVehiclePhotos(
                  vehicleId,
                  take,
                  (done) => setBusy(`Uploading ${done + 1} of ${take.length}…`),
                );
                setBusy("");
                setPhotos((all) => [...all, ...saved]);
                if (error) setError(error);
                router.refresh();
              }}
            />
          </label>
        )}
        <button
          type="button"
          className="button secondary small"
          disabled={!!busy}
          onClick={() => setOpen(false)}
        >
          Done
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
