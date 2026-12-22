"use client";
import { useState } from "react";

// A booked car's own photo. If the file is missing the panel simply shows its
// plain background instead of a broken-image icon and alt text.
export function CarPhoto({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className="vehicle-image">
      <img src={src} alt={alt} onError={() => setFailed(true)} />
    </div>
  );
}
