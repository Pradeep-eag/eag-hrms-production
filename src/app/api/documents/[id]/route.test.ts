import { Readable } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  connectDB: vi.fn(),
  documentBucket: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  authorize: mocks.authorize,
}));

vi.mock("@/lib/db", () => ({
  connectDB: mocks.connectDB,
}));

vi.mock("@/lib/documents", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/documents")>();

  return {
    ...actual,
    documentBucket: mocks.documentBucket,
  };
});

import { DELETE, GET } from "./route";

const DOCUMENT_ID = "507f1f77bcf86cd799439011";
const OWNER_ID = "507f191e810c19729de860ea";
const OTHER_EMPLOYEE_ID = "507f191e810c19729de860eb";

const employeeUser = {
  id: "user-employee",
  name: "Test Employee",
  email: "employee@example.com",
  role: "EMPLOYEE",
  employeeId: OWNER_ID,
  permissions: ["document.read.self"],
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
  openDownloadStream: vi.fn(),
  delete: vi.fn(),
};

function routeContext(id = DOCUMENT_ID) {
  return {
    params: Promise.resolve({ id }),
  };
}

function mockDocumentFind(files: unknown[]) {
  bucket.find.mockReturnValue({
    limit: vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue(files),
    }),
  });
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

describe("GET /api/documents/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connectDB.mockResolvedValue(undefined);
    mocks.documentBucket.mockReturnValue(bucket);
    mockAuthorizedUser(employeeUser);
  });

  it("returns 401 when the user is not authenticated", async () => {
    mockUnauthorized(401);

    const response = await GET(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(401);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 404 for an invalid document ID", async () => {
    const response = await GET(
      new Request("http://localhost/api/documents/invalid-id"),
      routeContext("invalid-id")
    );

    expect(response.status).toBe(404);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("allows an employee to view their own document", async () => {
    mockDocumentFind([
      {
        _id: DOCUMENT_ID,
        filename: "identity.pdf",
        length: 12,
        metadata: {
          employee: OWNER_ID,
          contentType: "application/pdf",
        },
      },
    ]);

    bucket.openDownloadStream.mockReturnValue(
      Readable.from([Buffer.from("test document")])
    );

    const response = await GET(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe(
      'inline; filename="identity.pdf"'
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe("test document");
  });

  it("returns 404 when an employee tries to view another employee's document", async () => {
    mockDocumentFind([
      {
        _id: DOCUMENT_ID,
        filename: "private.pdf",
        length: 12,
        metadata: {
          employee: OTHER_EMPLOYEE_ID,
          contentType: "application/pdf",
        },
      },
    ]);

    const response = await GET(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(404);
    expect(bucket.openDownloadStream).not.toHaveBeenCalled();
  });

  it("allows HR to view another employee's document", async () => {
    mockAuthorizedUser(hrUser);

    mockDocumentFind([
      {
        _id: DOCUMENT_ID,
        filename: "employee-document.pdf",
        length: 12,
        metadata: {
          employee: OTHER_EMPLOYEE_ID,
          contentType: "application/pdf",
        },
      },
    ]);

    bucket.openDownloadStream.mockReturnValue(
      Readable.from([Buffer.from("HR access")])
    );

    const response = await GET(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("HR access");
  });

  it("returns 404 when the document does not exist", async () => {
    mockDocumentFind([]);

    const response = await GET(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(404);
    expect(bucket.openDownloadStream).not.toHaveBeenCalled();
  });

  it("uses attachment disposition when download=1 is requested", async () => {
    mockDocumentFind([
      {
        _id: DOCUMENT_ID,
        filename: "certificate.pdf",
        length: 12,
        metadata: {
          employee: OWNER_ID,
          contentType: "application/pdf",
        },
      },
    ]);

    bucket.openDownloadStream.mockReturnValue(
      Readable.from([Buffer.from("download")])
    );

    const response = await GET(
      new Request(
        `http://localhost/api/documents/${DOCUMENT_ID}?download=1`
      ),
      routeContext()
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="certificate.pdf"'
    );
  });

  it("returns 500 when the database operation fails", async () => {
    mocks.connectDB.mockRejectedValue(new Error("Database unavailable"));

    const response = await GET(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(500);
  });
});

describe("DELETE /api/documents/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connectDB.mockResolvedValue(undefined);
    mocks.documentBucket.mockReturnValue(bucket);
    mockAuthorizedUser(hrUser);
    bucket.delete.mockResolvedValue(undefined);
  });

  it("returns 401 when the user is not authenticated", async () => {
    mockUnauthorized(401);

    const response = await DELETE(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(401);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 403 when the user lacks document.manage permission", async () => {
    mockUnauthorized(403);

    const response = await DELETE(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(403);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 404 for an invalid document ID", async () => {
    const response = await DELETE(
      new Request("http://localhost/api/documents/invalid-id"),
      routeContext("invalid-id")
    );

    expect(response.status).toBe(404);
    expect(bucket.delete).not.toHaveBeenCalled();
  });

  it("allows an authorized HR user to delete a document", async () => {
    const response = await DELETE(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(200);
    expect(bucket.delete).toHaveBeenCalledOnce();

    const body = await response.json();
    expect(body).toEqual({
      success: true,
      message: "Document deleted",
    });
  });

  it("returns 500 when GridFS deletion fails unexpectedly", async () => {
    bucket.delete.mockRejectedValue(new Error("GridFS unavailable"));

    const response = await DELETE(
      new Request(`http://localhost/api/documents/${DOCUMENT_ID}`),
      routeContext()
    );

    expect(response.status).toBe(500);
  });
});
