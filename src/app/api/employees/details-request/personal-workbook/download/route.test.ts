
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  connectDB: vi.fn(),
  findOne: vi.fn(),
  readWorkbook: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  authorize: mocks.authorize,
}));

vi.mock("@/lib/db", () => ({
  connectDB: mocks.connectDB,
}));

vi.mock("@/models/EmployeePersonalWorkbook", () => ({
  default: {
    findOne: mocks.findOne,
  },
}));

vi.mock("@/lib/employee-details-workbooks", () => ({
  readEmployeeDetailsWorkbook: mocks.readWorkbook,
}));

import { GET } from "./route";

const EMPLOYEE_ID = "507f1f77bcf86cd799439011";
const FILE_ID = "507f1f77bcf86cd799439012";

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const TEST_WORKBOOK_BYTES = Buffer.from("test workbook");

const TEST_WORKBOOK_SHA256 = createHash("sha256")
  .update(TEST_WORKBOOK_BYTES)
  .digest("hex");

const employeeUser = {
  id: "user-employee",
  name: "Test Employee",
  email: "employee@example.com",
  role: "EMPLOYEE",
  employeeId: EMPLOYEE_ID,
  permissions: ["employee.details.request.submit.self"],
};

function mockAuthorizedUser(user = employeeUser) {
  mocks.authorize.mockResolvedValue({ ok: true, user });
}

function mockUnauthorized(status = 401) {
  mocks.authorize.mockResolvedValue({
    ok: false,
    response: NextResponse.json(
      { success: false, message: "Not authorized" },
      { status }
    ),
  });
}

function mockWorkbook(record: unknown) {
  mocks.findOne.mockReturnValue({
    select: vi.fn().mockReturnValue({
      lean: vi.fn().mockResolvedValue(record),
    }),
  });
}

function workbookRecord(
  overrides: Record<string, unknown> = {}
) {
  return {
    fileId: FILE_ID,
    originalFileName: "employee-details.xlsx",
    contentType: XLSX_CONTENT_TYPE,
    size: TEST_WORKBOOK_BYTES.length,
    sha256: TEST_WORKBOOK_SHA256,
    ...overrides,
  };
}

describe("GET /api/employees/details-request/personal-workbook/download", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.connectDB.mockResolvedValue(undefined);
    mocks.readWorkbook.mockResolvedValue(TEST_WORKBOOK_BYTES);

    mockAuthorizedUser();
    mockWorkbook(workbookRecord());
  });

  it("returns the authorization response when unauthenticated", async () => {
    mockUnauthorized(401);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mocks.connectDB).not.toHaveBeenCalled();
    expect(mocks.readWorkbook).not.toHaveBeenCalled();
  });

  it("rejects users who are not employees", async () => {
    mockAuthorizedUser({
      ...employeeUser,
      role: "HR",
      employeeId: EMPLOYEE_ID,
    });

    const response = await GET();

    expect(response.status).toBe(403);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("rejects an employee account without a valid linked employee ID", async () => {
    mockAuthorizedUser({
      ...employeeUser,
      employeeId: "invalid-id",
    });

    const response = await GET();

    expect(response.status).toBe(400);
    expect(mocks.connectDB).not.toHaveBeenCalled();
  });

  it("returns 404 when the employee has no saved workbook", async () => {
    mockWorkbook(null);

    const response = await GET();

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      success: false,
      message: "You do not have a saved personal workbook yet.",
    });

    expect(mocks.readWorkbook).not.toHaveBeenCalled();
  });

  it("looks up only the authenticated employee's workbook", async () => {
    const response = await GET();

    expect(response.status).toBe(200);

    const query = mocks.findOne.mock.calls[0][0];

    expect(query.employee.toString()).toBe(EMPLOYEE_ID);
  });

  it("selects only the fields needed for the download, including the hash", async () => {
    await GET();

    expect(mocks.findOne.mock.results[0].value.select).toHaveBeenCalledWith(
      "fileId originalFileName contentType size sha256"
    );
  });

  it("downloads the workbook when its SHA-256 hash is valid", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(XLSX_CONTENT_TYPE);
    expect(response.headers.get("Content-Length")).toBe(
      String(TEST_WORKBOOK_BYTES.length)
    );
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");

    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="employee-details.xlsx"'
    );

    expect(response.headers.get("Content-Disposition")).toContain(
      "filename*=UTF-8''employee-details.xlsx"
    );

    expect(Buffer.from(await response.arrayBuffer())).toEqual(
      TEST_WORKBOOK_BYTES
    );

    expect(mocks.readWorkbook).toHaveBeenCalledWith(FILE_ID);
  });

  it("sanitizes unsafe filename characters before creating download headers", async () => {
    mockWorkbook(
      workbookRecord({
        originalFileName: "../../private;details.xlsx",
      })
    );

    const response = await GET();

    expect(response.status).toBe(200);

    const disposition =
      response.headers.get("Content-Disposition") ?? "";

    expect(disposition).not.toContain("/");
    expect(disposition).not.toContain('filename="../../');
    expect(disposition).toContain("private_details.xlsx");
  });

  it("uses a safe fallback filename when the stored filename is not an xlsx file", async () => {
    mockWorkbook(
      workbookRecord({
        originalFileName: "employee-details.pdf",
      })
    );

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="employee-personal-details.xlsx"'
    );
  });

  it("returns 500 when the downloaded file size does not match the stored size", async () => {
    mockWorkbook(workbookRecord({ size: 100 }));

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      message: "Your saved personal workbook could not be verified.",
    });
  });

  it("rejects a workbook when its stored SHA-256 hash is missing", async () => {
    mockWorkbook(workbookRecord({ sha256: undefined }));

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      message: "Your saved personal workbook could not be verified.",
    });
  });

  it("rejects a workbook when its stored SHA-256 hash is invalid", async () => {
    mockWorkbook(workbookRecord({ sha256: "invalid-hash" }));

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      message: "Your saved personal workbook could not be verified.",
    });
  });

  it("rejects a workbook when its downloaded contents do not match the stored SHA-256 hash", async () => {
    mockWorkbook(
      workbookRecord({
        sha256: "a".repeat(64),
      })
    );

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      message: "Your saved personal workbook could not be verified.",
    });
  });

  it("returns 500 when GridFS download fails", async () => {
    mocks.readWorkbook.mockRejectedValue(
      new Error("GridFS unavailable")
    );

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      message: "Unable to download your personal workbook.",
    });
  });

  it("returns 500 when the database operation fails", async () => {
    mocks.connectDB.mockRejectedValue(
      new Error("Database unavailable")
    );

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      message: "Unable to download your personal workbook.",
    });

    expect(mocks.readWorkbook).not.toHaveBeenCalled();
  });
});
