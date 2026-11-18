import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError } from "@/lib/api";
import {
  canReadDocuments,
  canUploadDocuments,
  cleanFileName,
  detectFileType,
  documentBucket,
  DOCUMENT_CATEGORIES,
  MAX_DOCUMENT_BYTES,
  type DocumentMetadata,
} from "@/lib/documents";
import { MAX_DOCUMENT_MB } from "@/lib/document-categories";

const TOO_BIG = `File must be ${MAX_DOCUMENT_MB} MB or smaller`;
import Employee from "@/models/Employee";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/employees/:id/documents
export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorize(["document.read.all", "document.read.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    // 404 rather than 403 so users cannot probe which employees exist
    if (!isValidObjectId(id) || !canReadDocuments(auth.user, id)) {
      return jsonError("Employee not found", 404);
    }

    await connectDB();

    const files = await documentBucket()
      .find({ "metadata.employee": id })
      .sort({ uploadDate: -1 })
      .toArray();

    const documents = files.map((file) => ({
      _id: String(file._id),
      fileName: file.filename,
      size: file.length,
      uploadedAt: file.uploadDate,
      category: file.metadata?.category,
      contentType: file.metadata?.contentType,
    }));

    return NextResponse.json({ success: true, documents });
  } catch (error) {
    console.error("List documents error:", error);
    return jsonError("Failed to fetch documents", 500);
  }
}

// POST /api/employees/:id/documents  (multipart form: file, category)
export async function POST(request: Request, context: RouteContext) {
  const auth = await authorize(["document.manage", "document.upload.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id) || !canUploadDocuments(auth.user, id)) {
      return jsonError("Employee not found", 404);
    }

    // Reject oversized uploads before reading the body (extra room for form fields)
    if (Number(request.headers.get("content-length") ?? 0) > MAX_DOCUMENT_BYTES + 64 * 1024) {
      return jsonError(TOO_BIG, 413);
    }

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const category = form?.get("category");

    if (!(file instanceof File) || file.size === 0) {
      return jsonError("Please choose a file", 400, { file: "Please choose a file" });
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      return jsonError(TOO_BIG, 413, { file: TOO_BIG });
    }
    if (typeof category !== "string" || !(DOCUMENT_CATEGORIES as readonly string[]).includes(category)) {
      return jsonError("Please choose a document type", 400, { category: "Please choose a document type" });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const contentType = detectFileType(bytes);
    if (!contentType) {
      return jsonError("Only PDF, JPG and PNG files are allowed", 400, {
        file: "Only PDF, JPG and PNG files are allowed",
      });
    }

    await connectDB();

    if (!(await Employee.exists({ _id: id }))) return jsonError("Employee not found", 404);

    const metadata: DocumentMetadata = {
      employee: id,
      category: category as DocumentMetadata["category"],
      contentType,
      uploadedBy: auth.user.id,
    };

    const upload = documentBucket().openUploadStream(cleanFileName(file.name), { metadata });
    await new Promise<void>((resolve, reject) => {
      upload.once("finish", () => resolve());
      upload.once("error", reject);
      upload.end(bytes);
    });

    return NextResponse.json(
      { success: true, message: "Document uploaded", documentId: String(upload.id) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Upload document error:", error);
    return jsonError("Failed to upload document", 500);
  }
}
