import { Readable } from "node:stream";
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError } from "@/lib/api";
import { canReadDocuments, documentBucket } from "@/lib/documents";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/documents/:id  (?download=1 saves the file instead of opening it)
export async function GET(request: Request, context: RouteContext) {
  const auth = await authorize(["document.read.all", "document.read.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Document not found", 404);

    await connectDB();

    const bucket = documentBucket();
    const fileId = new mongoose.Types.ObjectId(id);
    const [file] = await bucket.find({ _id: fileId }).limit(1).toArray();

    // Same 404 for "missing" and "not yours", so IDs cannot be probed
    if (!file || !canReadDocuments(auth.user, String(file.metadata?.employee))) {
      return jsonError("Document not found", 404);
    }

    const download = new URL(request.url).searchParams.get("download") === "1";
    const stream = Readable.toWeb(bucket.openDownloadStream(fileId)) as ReadableStream;

    return new Response(stream, {
      headers: {
        "Content-Type": file.metadata?.contentType ?? "application/octet-stream",
        "Content-Length": String(file.length),
        // File names are cleaned on upload, so they are safe inside the quotes
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${file.filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Download document error:", error);
    return jsonError("Failed to fetch document", 500);
  }
}

// DELETE /api/documents/:id
export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await authorize(["document.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Document not found", 404);

    await connectDB();

    try {
      await documentBucket().delete(new mongoose.Types.ObjectId(id));
    } catch (error) {
      // GridFS throws when the file does not exist
      if (error instanceof mongoose.mongo.MongoRuntimeError) {
        return jsonError("Document not found", 404);
      }
      throw error;
    }

    return NextResponse.json({ success: true, message: "Document deleted" });
  } catch (error) {
    console.error("Delete document error:", error);
    return jsonError("Failed to delete document", 500);
  }
}
