import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { trustedOrigin } from "@/lib/request";
import {
  DOCUMENT_KINDS,
  DocumentError,
  isDocumentKind,
  storeDocument,
} from "@/lib/documents";
// Staff upload a customer's licence or Ghana Card (multipart: file, kind)
// after seeing the original, for example at the office. It replaces any
// earlier upload of that side and is approved at once.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let current;
  try {
    current = await requireStaff("booking.write");
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!trustedOrigin(req))
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const { id } = await params;
  const customer = await db.user.findUnique({
    where: { id },
    select: { role: true, email: true },
  });
  if (!customer || customer.role !== "CUSTOMER")
    return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind");
  if (!(file instanceof File) || !isDocumentKind(kind))
    return NextResponse.json(
      { error: "Choose a file to upload." },
      { status: 400 },
    );
  try {
    const doc = await storeDocument(
      db,
      id,
      kind,
      new Uint8Array(await file.arrayBuffer()),
      current.user.id,
    );
    await db.auditEvent.create({
      data: {
        actorId: current.user.id,
        action: "DOCUMENT_UPLOADED_BY_STAFF",
        entityId: id,
        detail: `${customer.email}: ${DOCUMENT_KINDS[kind]}, approved`,
      },
    });
    return NextResponse.json({ id: doc.id, status: doc.status });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof DocumentError
            ? e.message
            : "The document could not be saved. Please try again.",
      },
      { status: 400 },
    );
  }
}
