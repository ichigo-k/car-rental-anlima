"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { shrinkImage } from "@/lib/shrink-image";
import { DOCUMENT_KINDS, type DocumentKind } from "@/lib/documents-labels";

type Doc = { id: string; status: string };
const STATUS: Record<string, string> = {
  PENDING: "Uploaded by the customer · to review",
  APPROVED: "Approved",
  REJECTED: "Not accepted",
};
// Staff photograph or scan a customer's licence and Ghana Card, after seeing
// the originals, and save them to the customer's account as approved.
export function StaffDocuments({
  userId,
  docs: initial,
}: {
  userId: string;
  docs: Partial<Record<DocumentKind, Doc>>;
}) {
  const router = useRouter();
  const [docs, setDocs] = useState(initial);
  const [busy, setBusy] = useState<DocumentKind | null>(null);
  const [error, setError] = useState("");
  async function upload(kind: DocumentKind, file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    setError("");
    const body = new FormData();
    body.append("file", await shrinkImage(file, 2000, 0.85), file.name);
    body.append("kind", kind);
    const r = await fetch(`/api/admin/customers/${userId}/documents`, {
      method: "POST",
      body,
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(null);
    if (!r?.ok)
      return setError(
        `${DOCUMENT_KINDS[kind]}: ${d?.error ?? "could not be uploaded."}`,
      );
    setDocs((all) => ({ ...all, [kind]: { id: d.id, status: d.status } }));
    router.refresh();
  }
  return (
    <div className="staff-documents">
      <h3>Upload documents for the customer</h3>
      <p className="field-hint">
        Only after seeing the original cards. Uploads are saved to the
        customer&apos;s account as approved, and replace anything uploaded
        before. Photos or PDFs up to 8 MB.
      </p>
      <ul>
        {(Object.keys(DOCUMENT_KINDS) as DocumentKind[]).map((kind) => {
          const doc = docs[kind];
          return (
            <li key={kind}>
              <span>
                <strong>{DOCUMENT_KINDS[kind]}</strong>
                <small>{doc ? STATUS[doc.status] : "Not uploaded"}</small>
              </span>
              {doc && (
                <a
                  href={`/api/admin/documents/${doc.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View
                </a>
              )}
              <label
                className={`button small secondary${busy ? " disabled" : ""}`}
              >
                {busy === kind ? "Uploading…" : doc ? "Replace" : "Upload"}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  hidden
                  disabled={!!busy}
                  onChange={(e) => {
                    void upload(kind, e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
