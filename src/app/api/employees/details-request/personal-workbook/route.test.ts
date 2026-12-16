import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  connectDB: vi.fn(),
  findOne: vi.fn(),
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

import { GET } from "./route";

const EMPLOYEE_ID = "507f1f77bcf86cd799439011";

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

describe("GET /api/employees/details-request/personal-workbook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connectDB.mockResolvedValue(undefined);
    mockAuthorizedUser();
    mockWorkbook(null);
  });

  it("returns the authorization response when unauthenticated", async () => {
    mockUnauthorized(401);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mocks.connectDB).not.toHaveBeenCalled();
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

  it("returns hasPersonalWorkbook false when no workbook exists", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      hasPersonalWorkbook: false,
      workbook: null,
    });

    expect(mocks.findOne).toHaveBeenCalledWith({
      employee: expect.anything(),
    });
  });

  it("looks up only the authenticated employee's workbook", async () => {
    const response = await GET();

    expect(response.status).toBe(200);

    const query = mocks.findOne.mock.calls[0][0];

    expect(query.employee.toString()).toBe(EMPLOYEE_ID);
  });

  it("returns workbook details without exposing internal identifiers or hashes", async () => {
    const updatedAt = new Date("2026-12-01T10:00:00.000Z");

    mockWorkbook({
      originalFileName: "employee-details.xlsx",
      size: 2048,
      updatedAt,
      fileId: "507f1f77bcf86cd799439012",
      sha256: "a".repeat(64),
    });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");

    const body = await response.json();

    expect(body).toEqual({
      success: true,
      hasPersonalWorkbook: true,
      workbook: {
        fileName: "employee-details.xlsx",
        size: 2048,
        updatedAt: updatedAt.toISOString(),
      },
    });

    expect(JSON.stringify(body)).not.toContain("fileId");
    expect(JSON.stringify(body)).not.toContain("sha256");
    expect(JSON.stringify(body)).not.toContain("507f1f77bcf86cd799439012");
  });

  it("selects only the permitted workbook status fields", async () => {
    await GET();

    expect(mocks.findOne.mock.results[0].value.select).toHaveBeenCalledWith(
      "originalFileName size updatedAt"
    );
  });

  it("returns 500 when the database operation fails", async () => {
    mocks.connectDB.mockRejectedValue(new Error("Database unavailable"));

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      message: "Unable to check your personal workbook.",
    });
  });
});

