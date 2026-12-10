import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  connectDB: vi.fn(),
  documentBucket: vi.fn(),
  employeeExists: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  authorize: mocks.authorize,
}));

vi.mock("@/lib/db", () => ({
  connectDB: mocks.connectDB,
}));

vi.mock("@/models/Employee", () => ({
  default: {
    exists: mocks.employeeExists,
  },
}));

vi.mock("@/lib/documents", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/documents")>();

  return {
    ...actual,
    documentBucket: mocks.documentBucket,
  };
});

import { GET, POST } from "./route";

const OWNER_ID = "507f191e810c19729de860ea";
const OTHER_EMPLOYEE_ID = "507f191e810c19729de860eb";
const DOCUMENT_ID = "507f1f77bcf86cd799439011";

const employeeUser = {
  id: "user-employee",
  name: "Test Employee",
  email: "employee@example.com",
  role: "EMPLOYEE",
  employeeId: OWNER_ID,
  permissions: ["document.read.self", "document.upload.self"],
};

const hrUser = {
  id: "user-hr",
  name: "HR User",
  email: "hr@example.com",
  role: "HR",
  employeeId: null,
  permissions: ["document.read.all", "document.manage"],
};

const bucket = {
  find: vi.fn(),
  openUploadStream: vi.fn(),
};

function routeContext(id = OWNER_ID) {
  return {
    params: Promise.resolve({ id }),
  };
}

function mockAuthorizedUser(user: typeof employeeUser | typeof hrUser) {
  mocks.authorize.mockResolvedValue({ ok: true, user });
}

function mockUnauthorized(status = 403) {
  mocks.authorize.mockResolvedValue({
    ok: false,
    response: NextResponse.json(
      { success: false, message: "Not authorized" },
      { status }
    ),
  });
}

function mockDocumentFind(files: unknown[]) {
  bucket.find.mockReturnValue({
    sort: vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue(files),
    }),
  });
}

function pdfFile(
  name = "identity.pdf",
  bytes = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]
) {
  return new File([new Uint8Array(bytes)], name, {
    type: "application/pdf",
  });
}

function uploadRequest(
  file?: File,
  category = "PAN"
) {
  const form = new FormData();

  if (file) form.set("file", file);
  form.set("category", category);

  return new Request(
    `http://localhost/api/employees/${OWNER_ID}/documents`,
    {
      method: "POST",
      body: form,
    }
  );
}

function mockSuccessfulUpload() {
  const stream = new EventEmitter() as EventEmitter & {
    id: string;
    end: (bytes: Uint8Array) => void;
  };

  stream.id = DOCUMENT_ID;
  stream.end = vi.fn(() => {
    queueMicrotask(() => stream.emit("finish"));
  });

  bucket.openUploadStream.mockReturnValue(stream);
  return stream;
}

describe("GET /api/employees/[id]/documents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connectDB.mockResolvedValue(undefined);
    mocks.documentBucket.mockReturnValue(bucket);
    mockAuthorizedUser(employeeUser);
  });

  it("returns 401 when the user is not authenticated", async () => {
    mockUnauthorized(401);

    const response = await GET(
      new Request(`http://localhost/api/employees/${OWNER_ID}/documents`),
      routeContext()
    );

    expect(response.status).toBe(401);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 404 for an invalid employee ID", async () => {
    const response = await GET(
      new Request("http://localhost/api/employees/invalid-id/documents"),
      routeContext("invalid-id")
    );

    expect(response.status).toBe(404);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("allows an employee to list their own documents", async () => {
    mockDocumentFind([
      {
        _id: DOCUMENT_ID,
        filename: "identity.pdf",
        length: 1024,
        uploadDate: new Date("2026-12-01T10:00:00.000Z"),
        metadata: {
          employee: OWNER_ID,
          category: "PAN",
          contentType: "application/pdf",
        },
      },
    ]);

    const response = await GET(
      new Request(`http://localhost/api/employees/${OWNER_ID}/documents`),
      routeContext()
    );

    expect(response.status).toBe(200);

    const body = await response.json();

    expect(body.success).toBe(true);
    expect(body.documents).toHaveLength(1);
    expect(body.documents[0]).toMatchObject({
      _id: DOCUMENT_ID,
      fileName: "identity.pdf",
      size: 1024,
      category: "PAN",
      contentType: "application/pdf",
    });

    expect(bucket.find).toHaveBeenCalledWith({
      "metadata.employee": OWNER_ID,
    });
  });

  it("returns 404 when an employee tries to list another employee's documents", async () => {
    const response = await GET(
      new Request(
        `http://localhost/api/employees/${OTHER_EMPLOYEE_ID}/documents`
      ),
      routeContext(OTHER_EMPLOYEE_ID)
    );

    expect(response.status).toBe(404);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("allows HR to list another employee's documents", async () => {
    mockAuthorizedUser(hrUser);
    mockDocumentFind([]);

    const response = await GET(
      new Request(
        `http://localhost/api/employees/${OTHER_EMPLOYEE_ID}/documents`
      ),
      routeContext(OTHER_EMPLOYEE_ID)
    );

    expect(response.status).toBe(200);
    expect((await response.json()).documents).toEqual([]);

    expect(bucket.find).toHaveBeenCalledWith({
      "metadata.employee": OTHER_EMPLOYEE_ID,
    });
  });

  it("returns 500 when the database operation fails", async () => {
    mocks.connectDB.mockRejectedValue(new Error("Database unavailable"));

    const response = await GET(
      new Request(`http://localhost/api/employees/${OWNER_ID}/documents`),
      routeContext()
    );

    expect(response.status).toBe(500);
  });
});

describe("POST /api/employees/[id]/documents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connectDB.mockResolvedValue(undefined);
    mocks.documentBucket.mockReturnValue(bucket);
    mocks.employeeExists.mockResolvedValue({ _id: OWNER_ID });
    mockAuthorizedUser(employeeUser);
  });

  it("returns 401 when the user is not authenticated", async () => {
    mockUnauthorized(401);

    const response = await POST(
      uploadRequest(pdfFile()),
      routeContext()
    );

    expect(response.status).toBe(401);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 403 when the user lacks upload permission", async () => {
    mockUnauthorized(403);

    const response = await POST(
      uploadRequest(pdfFile()),
      routeContext()
    );

    expect(response.status).toBe(403);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 404 when an employee tries to upload for another employee", async () => {
    const response = await POST(
      uploadRequest(pdfFile()),
      routeContext(OTHER_EMPLOYEE_ID)
    );

    expect(response.status).toBe(404);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 404 for an invalid employee ID", async () => {
    const response = await POST(
      uploadRequest(pdfFile()),
      routeContext("invalid-id")
    );

    expect(response.status).toBe(404);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("rejects oversized requests before reading the form body", async () => {
    const request = new Request(
      `http://localhost/api/employees/${OWNER_ID}/documents`,
      {
        method: "POST",
        headers: {
          "content-length": String(3 * 1024 * 1024),
        },
      }
    );

    const response = await POST(request, routeContext());

    expect(response.status).toBe(413);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 400 when no file is provided", async () => {
    const response = await POST(
      uploadRequest(undefined),
      routeContext()
    );

    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe("Please choose a file");
  });

  it("returns 400 when an empty file is provided", async () => {
    const response = await POST(
      uploadRequest(new File([], "empty.pdf")),
      routeContext()
    );

    expect(response.status).toBe(400);
  });

  it("returns 413 when the uploaded file exceeds the size limit", async () => {
    const largeFile = new File(
      [new Uint8Array(2 * 1024 * 1024 + 1)],
      "large.pdf"
    );

    const response = await POST(
      uploadRequest(largeFile),
      routeContext()
    );

    expect(response.status).toBe(413);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 400 when the document category is invalid", async () => {
    const response = await POST(
      uploadRequest(pdfFile(), "Invalid Category"),
      routeContext()
    );

    expect(response.status).toBe(400);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("rejects files whose contents do not match an allowed file signature", async () => {
    const invalidFile = pdfFile("fake.pdf", [
      0x00, 0x01, 0x02, 0x03,
    ]);

    const response = await POST(
      uploadRequest(invalidFile),
      routeContext()
    );

    expect(response.status).toBe(400);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 404 when the employee does not exist in the database", async () => {
    mocks.employeeExists.mockResolvedValue(null);

    const response = await POST(
      uploadRequest(pdfFile()),
      routeContext()
    );

    expect(response.status).toBe(404);
    expect(bucket.openUploadStream).not.toHaveBeenCalled();
  });

  it("uploads an employee's own document with the expected metadata", async () => {
    const stream = mockSuccessfulUpload();

    const response = await POST(
      uploadRequest(pdfFile("identity document.pdf")),
      routeContext()
    );

    expect(response.status).toBe(201);

    const body = await response.json();

    expect(body).toEqual({
      success: true,
      message: "Document uploaded",
      documentId: DOCUMENT_ID,
    });

    expect(mocks.employeeExists).toHaveBeenCalledWith({
      _id: OWNER_ID,
    });

    expect(bucket.openUploadStream).toHaveBeenCalledWith(
      "identity document.pdf",
      {
        metadata: {
          employee: OWNER_ID,
          category: "PAN",
          contentType: "application/pdf",
          uploadedBy: employeeUser.id,
        },
      }
    );

    expect(stream.end).toHaveBeenCalledOnce();
  });

  it("allows HR to upload a document for another employee", async () => {
    mockAuthorizedUser(hrUser);
    mockSuccessfulUpload();

    const response = await POST(
      uploadRequest(pdfFile()),
      routeContext(OTHER_EMPLOYEE_ID)
    );

    expect(response.status).toBe(201);

    expect(bucket.openUploadStream).toHaveBeenCalledWith(
      "identity.pdf",
      {
        metadata: {
          employee: OTHER_EMPLOYEE_ID,
          category: "PAN",
          contentType: "application/pdf",
          uploadedBy: hrUser.id,
        },
      }
    );
  });

  it("returns 500 when the database connection fails", async () => {
    mocks.connectDB.mockRejectedValue(new Error("Database unavailable"));

    const response = await POST(
      uploadRequest(pdfFile()),
      routeContext()
    );

    expect(response.status).toBe(500);
    expect(bucket.openUploadStream).not.toHaveBeenCalled();
  });

  it("returns 500 when the GridFS upload stream fails", async () => {
    const stream = new EventEmitter() as EventEmitter & {
      id: string;
      end: (bytes: Uint8Array) => void;
    };

    stream.id = DOCUMENT_ID;
    stream.end = vi.fn(() => {
      queueMicrotask(() => {
        stream.emit("error", new Error("GridFS upload failed"));
      });
    });

    bucket.openUploadStream.mockReturnValue(stream);

    const response = await POST(
      uploadRequest(pdfFile()),
      routeContext()
    );

    expect(response.status).toBe(500);
  });
});
