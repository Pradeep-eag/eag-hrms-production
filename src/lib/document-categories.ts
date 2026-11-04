// Kept apart from documents.ts so client components can import it without mongoose
export const DOCUMENT_CATEGORIES = [
  "PAN",
  "Aadhaar",
  "Educational Certificate",
  "Offer Letter",
  "Employment Agreement",
  "Joining Document",
  "Identity Document",
  "Other",
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB
