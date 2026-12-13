"use client";
import { useRef, useState, type ReactNode } from "react";
import { VehicleImage } from "./vehicle-image";

// The car's photos on its page: the main photo with previous/next arrows and
// a row of thumbnails. Swipes left and right on touch screens. With one photo
// it is just that photo.
export function CarGallery({
  slug,
  name,
  photos,
  overlay,
}: {
  slug: string;
  name: string;
  photos: string[];
  overlay?: ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const count = photos.length;
  const go = (step: number) => setIndex((i) => (i + step + count) % count);
  const many = count > 1;
  return (
    <div className="car-gallery">
      <div
        className="reservation-car-photo"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (!many || touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        }}
      >
        <VehicleImage
          slug={slug}
          image={photos[index]}
          name={many ? `${name}, photo ${index + 1} of ${count}` : name}
        />
        {overlay}
        {many && (
          <>
            <button
              type="button"
              className="car-gallery-nav prev"
              aria-label="Previous photo"
              onClick={() => go(-1)}
            >
              ‹
            </button>
            <button
              type="button"
              className="car-gallery-nav next"
              aria-label="Next photo"
              onClick={() => go(1)}
            >
              ›
            </button>
            <span className="car-gallery-count" aria-live="polite">
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>
      {many && (
        <div className="car-gallery-thumbs">
          {photos.map((src, i) => (
            <button
              type="button"
              key={src}
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => setIndex(i)}
            >
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
