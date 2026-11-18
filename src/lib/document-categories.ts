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

// Upload size limit; every check and message uses these two values
export const MAX_DOCUMENT_MB = 2;
export const MAX_DOCUMENT_BYTES = MAX_DOCUMENT_MB * 1024 * 1024;
