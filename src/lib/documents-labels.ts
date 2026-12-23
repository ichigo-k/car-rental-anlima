// The four document sides, shared by server code and browser components.
export const DOCUMENT_KINDS = {
  LICENCE_FRONT: "Driving licence (front)",
  LICENCE_BACK: "Driving licence (back)",
  ID_FRONT: "Ghana Card (front)",
  ID_BACK: "Ghana Card (back)",
} as const;
export type DocumentKind = keyof typeof DOCUMENT_KINDS;
