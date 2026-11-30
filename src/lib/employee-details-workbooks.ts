
import mongoose from "mongoose";
import { Readable } from "node:stream";

export const EMPLOYEE_DETAILS_WORKBOOK_BUCKET =
  "employee_details_workbooks";

const MAX_WORKBOOK_BYTES = 5 * 1024 * 1024;

export type EmployeeDetailsWorkbookMetadata = {
  employee: string;
  requestedBy: string;
  originalFileName: string;
  contentType: string;
  size: number;
  sha256: string;
};

export function employeeDetailsWorkbookBucket() {
  const db = mongoose.connection.db;

  if (!db) {
    throw new Error("Database is not connected.");
  }

  return new mongoose.mongo.GridFSBucket(db, {
    bucketName: EMPLOYEE_DETAILS_WORKBOOK_BUCKET,
  });
}

export async function storeEmployeeDetailsWorkbook(
  bytes: Buffer,
  metadata: EmployeeDetailsWorkbookMetadata
): Promise<string> {
  if (bytes.length === 0 || bytes.length > MAX_WORKBOOK_BYTES) {
    throw new Error("Invalid workbook size.");
  }

  if (metadata.size !== bytes.length) {
    throw new Error("Workbook size metadata does not match its contents.");
  }

  if (!/^[a-f0-9]{64}$/i.test(metadata.sha256)) {
    throw new Error("Invalid workbook SHA-256 hash.");
  }

  const bucket = employeeDetailsWorkbookBucket();

  const uploadStream = bucket.openUploadStream(
    metadata.originalFileName,
    {
      metadata: {
        employee: new mongoose.Types.ObjectId(metadata.employee),
        requestedBy: new mongoose.Types.ObjectId(metadata.requestedBy),
        originalFileName: metadata.originalFileName,
        contentType: metadata.contentType,
        size: metadata.size,
        sha256: metadata.sha256,
        uploadedAt: new Date(),
      },
    }
  );

  try {
    await new Promise<void>((resolve, reject) => {
      uploadStream.once("error", reject);
      uploadStream.once("finish", resolve);

      Readable.from(bytes).pipe(uploadStream);
    });

    return uploadStream.id.toString();
  } catch (error) {
    // Best-effort cleanup if the upload did not finish.
    uploadStream.destroy();

    try {
      await bucket.delete(uploadStream.id);
    } catch (cleanupError) {
      console.error(
        "Failed to clean up a partial employee workbook upload:",
        cleanupError
      );
    }

    throw error;
  }
}

export async function readEmployeeDetailsWorkbook(
  fileId: string
): Promise<Buffer> {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    throw new Error("Invalid employee details workbook file ID.");
  }

  const bucket = employeeDetailsWorkbookBucket();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  await new Promise<void>((resolve, reject) => {
    const downloadStream = bucket.openDownloadStream(
      new mongoose.Types.ObjectId(fileId)
    );

    downloadStream.on("data", (chunk: Buffer | Uint8Array) => {
      const buffer = Buffer.from(chunk);
      totalBytes += buffer.length;

      if (totalBytes > MAX_WORKBOOK_BYTES) {
        downloadStream.destroy(
          new Error("Stored employee workbook exceeds the 5 MB limit.")
        );
        return;
      }

      chunks.push(buffer);
    });

    downloadStream.once("error", reject);
    downloadStream.once("end", resolve);
  });

  return Buffer.concat(chunks, totalBytes);
}