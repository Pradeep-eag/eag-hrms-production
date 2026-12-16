import mongoose from "mongoose";
import type { SessionUser } from "@/lib/session";
import type { DocumentCategory } from "@/lib/document-categories";

// Employee documents (spec section 7) are stored in MongoDB GridFS, bucket
// "documents". Each file's metadata says which employee it belongs to.

export { DOCUMENT_CATEGORIES, MAX_DOCUMENT_BYTES } from "@/lib/document-categories";

export type DocumentMetadata = {
  employee: string;
  category: DocumentCategory;
  contentType: string;
  uploadedBy: string;
};

export function documentBucket() {
  const db = mongoose.connection.db;
  if (!db) throw new Error("Database is not connected");
  return new mongoose.mongo.GridFSBucket(db, { bucketName: "documents" });
}

// The browser's Content-Type can be faked, so the real type is read from the
// first bytes of the file. Only PDF, JPEG and PNG are accepted.
export function detectFileType(bytes: Uint8Array): string | null {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts([0x25, 0x50, 0x44, 0x46])) return "application/pdf"; // %PDF
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  return null;
}

// Spec: "Employees must never be able to access another employee's documents."
export function canReadDocuments(user: SessionUser, employeeId: string) {
  return (
    user.permissions.includes("document.read.all") ||
    (user.permissions.includes("document.read.self") && user.employeeId === employeeId)
  );
}

export function canUploadDocuments(user: SessionUser, employeeId: string) {
  return (
    user.permissions.includes("document.manage") ||
    (user.permissions.includes("document.upload.self") && user.employeeId === employeeId)
  );
}

// Keep the name safe for storage and the Content-Disposition header
export function cleanFileName(name: string) {
  const cleaned = name.replace(/[^\w.\- ()]/g, "_").trim().slice(0, 150);
  return cleaned || "document";
}
