import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readPhoto } from "@/lib/photos";
// Car gallery photos are public. Only files recorded as a car photo are
// served here, never inspection photos that share the same storage.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const storageKey = (await params).key.join("/");
  const photo = await db.vehiclePhoto.findUnique({ where: { storageKey } });
  if (!photo) return new NextResponse("Not found", { status: 404 });
  try {
    const bytes = await readPhoto(photo.storageKey);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": photo.contentType,
        "Content-Length": String(bytes.length),
        // Each upload gets a new file name, so the file never changes.
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
