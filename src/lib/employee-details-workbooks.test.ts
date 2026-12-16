import { PassThrough, Readable, Writable } from "node:stream";
import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  db: null as object | null,
  bucket: {
    openUploadStream: vi.fn(),
    openDownloadStream: vi.fn(),
    delete: vi.fn(),
  },
  GridFSBucket: vi.fn(),
}));

vi.mock("mongoose", async (importOriginal) => {
  const actual = await importOriginal<typeof import("mongoose")>();

  return {
    ...actual,
    default: {
      ...actual.default,
      connection: {
        get db() {
          return mocks.db;
        },
      },
      mongo: {
        ...actual.default.mongo,
        GridFSBucket: mocks.GridFSBucket,
      },
    },
  };
});

import {
  EMPLOYEE_DETAILS_WORKBOOK_BUCKET,
  employeeDetailsWorkbookBucket,
  readEmployeeDetailsWorkbook,
  storeEmployeeDetailsWorkbook,
} from "./employee-details-workbooks";

const EMPLOYEE_ID = "507f1f77bcf86cd799439011";
const REQUESTER_ID = "507f1f77bcf86cd799439012";
const FILE_ID = "507f1f77bcf86cd799439013";
const VALID_HASH = "a".repeat(64);
const MAX_WORKBOOK_BYTES = 5 * 1024 * 1024;

function validMetadata(size: number) {
  return {
    employee: EMPLOYEE_ID,
    requestedBy: REQUESTER_ID,
    originalFileName: "employee-details.xlsx",
    contentType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    size,
    sha256: VALID_HASH,
  };
}

describe("employee-details-workbooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.db = {};
    mocks.bucket.openUploadStream.mockReset();
    mocks.bucket.openDownloadStream.mockReset();
    mocks.bucket.delete.mockReset();
    mocks.bucket.delete.mockResolvedValue(undefined);

    mocks.GridFSBucket.mockReset();
    mocks.GridFSBucket.mockImplementation(function () {
  return mocks.bucket;
});
  });

  describe("employeeDetailsWorkbookBucket", () => {
    it("creates the dedicated GridFS bucket", () => {
      const db = mocks.db;

      const bucket = employeeDetailsWorkbookBucket();

      expect(bucket).toBe(mocks.bucket);
      expect(mocks.GridFSBucket).toHaveBeenCalledWith(db, {
        bucketName: EMPLOYEE_DETAILS_WORKBOOK_BUCKET,
      });
    });

    it("throws when the database is not connected", () => {
      mocks.db = null;

      expect(() => employeeDetailsWorkbookBucket()).toThrow(
        "Database is not connected."
      );

      expect(mocks.GridFSBucket).not.toHaveBeenCalled();
    });
  });

  describe("storeEmployeeDetailsWorkbook", () => {
    it("rejects an empty workbook", async () => {
      await expect(
        storeEmployeeDetailsWorkbook(
          Buffer.alloc(0),
          validMetadata(0)
        )
      ).rejects.toThrow("Invalid workbook size.");

      expect(mocks.GridFSBucket).not.toHaveBeenCalled();
    });

    it("rejects a workbook larger than 5 MB", async () => {
      const bytes = Buffer.alloc(MAX_WORKBOOK_BYTES + 1);

      await expect(
        storeEmployeeDetailsWorkbook(
          bytes,
          validMetadata(bytes.length)
        )
      ).rejects.toThrow("Invalid workbook size.");

      expect(mocks.GridFSBucket).not.toHaveBeenCalled();
    });

    it("rejects a size that does not match the workbook contents", async () => {
      const bytes = Buffer.from("workbook");

      await expect(
        storeEmployeeDetailsWorkbook(
          bytes,
          validMetadata(bytes.length + 1)
        )
      ).rejects.toThrow(
        "Workbook size metadata does not match its contents."
      );

      expect(mocks.GridFSBucket).not.toHaveBeenCalled();
    });

    it("rejects an invalid SHA-256 hash", async () => {
      const bytes = Buffer.from("workbook");

      await expect(
        storeEmployeeDetailsWorkbook(bytes, {
          ...validMetadata(bytes.length),
          sha256: "invalid-hash",
        })
      ).rejects.toThrow("Invalid workbook SHA-256 hash.");

      expect(mocks.GridFSBucket).not.toHaveBeenCalled();
    });

    it("uploads the workbook with its metadata and returns the file ID", async () => {
      const bytes = Buffer.from("valid workbook contents");
      const uploadStream = new PassThrough() as PassThrough & {
        id: mongoose.Types.ObjectId;
      };

      uploadStream.id = new mongoose.Types.ObjectId(FILE_ID);
      mocks.bucket.openUploadStream.mockReturnValue(uploadStream);

      const result = await storeEmployeeDetailsWorkbook(
        bytes,
        validMetadata(bytes.length)
      );

      expect(result).toBe(FILE_ID);
      expect(mocks.bucket.openUploadStream).toHaveBeenCalledTimes(1);

      const [filename, options] =
        mocks.bucket.openUploadStream.mock.calls[0];

      expect(filename).toBe("employee-details.xlsx");
      expect(options.metadata).toEqual(
        expect.objectContaining({
          employee: expect.any(mongoose.Types.ObjectId),
          requestedBy: expect.any(mongoose.Types.ObjectId),
          originalFileName: "employee-details.xlsx",
          contentType: validMetadata(bytes.length).contentType,
          size: bytes.length,
          sha256: VALID_HASH,
          uploadedAt: expect.any(Date),
        })
      );
    });

    it("cleans up a partially uploaded file when the upload fails", async () => {
      const bytes = Buffer.from("workbook");
      const uploadError = new Error("Upload failed");

      const uploadStream = new Writable({
        write(_chunk, _encoding, callback) {
          callback(uploadError);
        },
      }) as Writable & {
        id: mongoose.Types.ObjectId;
      };

      uploadStream.id = new mongoose.Types.ObjectId(FILE_ID);
      mocks.bucket.openUploadStream.mockReturnValue(uploadStream);

      await expect(
        storeEmployeeDetailsWorkbook(
          bytes,
          validMetadata(bytes.length)
        )
      ).rejects.toThrow("Upload failed");

      expect(mocks.bucket.delete).toHaveBeenCalledWith(
        uploadStream.id
      );
    });

    it("preserves the original upload error if cleanup also fails", async () => {
      const bytes = Buffer.from("workbook");
      const uploadError = new Error("Upload failed");

      const uploadStream = new Writable({
        write(_chunk, _encoding, callback) {
          callback(uploadError);
        },
      }) as Writable & {
        id: mongoose.Types.ObjectId;
      };

      uploadStream.id = new mongoose.Types.ObjectId(FILE_ID);
      mocks.bucket.openUploadStream.mockReturnValue(uploadStream);
      mocks.bucket.delete.mockRejectedValue(
        new Error("Cleanup failed")
      );

      await expect(
        storeEmployeeDetailsWorkbook(
          bytes,
          validMetadata(bytes.length)
        )
      ).rejects.toThrow("Upload failed");

      expect(mocks.bucket.delete).toHaveBeenCalledWith(
        uploadStream.id
      );
    });
  });

  describe("readEmployeeDetailsWorkbook", () => {
    it("rejects an invalid GridFS file ID", async () => {
      await expect(
        readEmployeeDetailsWorkbook("invalid-id")
      ).rejects.toThrow(
        "Invalid employee details workbook file ID."
      );

      expect(mocks.GridFSBucket).not.toHaveBeenCalled();
    });

    it("reads and combines downloaded workbook chunks", async () => {
      const firstChunk = Buffer.from("employee ");
      const secondChunk = Buffer.from("workbook");

      mocks.bucket.openDownloadStream.mockReturnValue(
        Readable.from([firstChunk, secondChunk])
      );

      const result = await readEmployeeDetailsWorkbook(FILE_ID);

      expect(result).toEqual(
        Buffer.concat([firstChunk, secondChunk])
      );

      expect(mocks.bucket.openDownloadStream).toHaveBeenCalledWith(
        new mongoose.Types.ObjectId(FILE_ID)
      );
    });

    it("rejects when the download stream emits an error", async () => {
      const downloadError = new Error("Download failed");

      const failingStream = Readable.from(
        (async function* () {
          throw downloadError;
        })()
      );

      mocks.bucket.openDownloadStream.mockReturnValue(
        failingStream
      );

      await expect(
        readEmployeeDetailsWorkbook(FILE_ID)
      ).rejects.toThrow("Download failed");
    });

    it("rejects a stored workbook larger than 5 MB", async () => {
      const oversizedChunk = Buffer.alloc(
        MAX_WORKBOOK_BYTES + 1
      );

      mocks.bucket.openDownloadStream.mockReturnValue(
        Readable.from([oversizedChunk])
      );

      await expect(
        readEmployeeDetailsWorkbook(FILE_ID)
      ).rejects.toThrow(
        "Stored employee workbook exceeds the 5 MB limit."
      );
    });
  });
});
