
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, jsonError, readJson } from "@/lib/api";
import Employee, { type EmploymentType } from "@/models/Employee";

const MAX_BULK_SIZE = 100;

const EMPLOYMENT_TYPES: readonly EmploymentType[] = [
  "Full Time",
  "Part Time",
  "Intern",
  "Contract",
];

type BulkEmployeeInput = {
  employeeId: string;
  firstName: string;
  lastName: string;
};

type RowResult = {
  row: number;
  employeeId: string;
  success: boolean;
  message: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateRow(value: unknown): {
  data?: BulkEmployeeInput;
  error?: string;
} {
  if (!isRecord(value)) {
    return { error: "Invalid employee row" };
  }

  const employeeId =
    typeof value.employeeId === "string" ? value.employeeId.trim() : "";

  const firstName =
    typeof value.firstName === "string" ? value.firstName.trim() : "";

  const lastName =
    typeof value.lastName === "string" ? value.lastName.trim() : "";

  if (!employeeId) return { error: "Employee ID is required" };

  if (!/^[A-Za-z0-9_-]+$/.test(employeeId)) {
    return { error: "Employee ID contains invalid characters" };
  }

  if (!firstName) return { error: "First name is required" };
  if (!lastName) return { error: "Last name is required" };

  if (employeeId.length > 50) return { error: "Employee ID is too long" };
  if (firstName.length > 100) return { error: "First name is too long" };
  if (lastName.length > 100) return { error: "Last name is too long" };

  return {
    data: { employeeId, firstName, lastName },
  };
}

// POST /api/employees/bulk
export async function POST(request: Request) {
  const auth = await authorize(["employee.create"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await readJson(request);

    if (!isRecord(body) || !Array.isArray(body.employees)) {
      return jsonError("Please provide an employees array", 400);
    }

    const rows = body.employees;

    if (rows.length === 0) {
      return jsonError("Please provide at least one employee", 400);
    }

    if (rows.length > MAX_BULK_SIZE) {
      return jsonError(
        `A maximum of ${MAX_BULK_SIZE} employees can be uploaded at once`,
        400
      );
    }

    await connectDB();

    const results: RowResult[] = [];

    const validRows: {
      row: number;
      data: BulkEmployeeInput;
    }[] = [];

    const seenIds = new Set<string>();

    for (let index = 0; index < rows.length; index++) {
      const rowNumber = index + 1;
      const validation = validateRow(rows[index]);

      if (!validation.data) {
        results.push({
          row: rowNumber,
          employeeId: "",
          success: false,
          message: validation.error ?? "Invalid employee data",
        });
        continue;
      }

      const data = validation.data;
      const normalizedId = data.employeeId.toLowerCase();

      if (seenIds.has(normalizedId)) {
        results.push({
          row: rowNumber,
          employeeId: data.employeeId,
          success: false,
          message: "Duplicate employee ID in this upload",
        });
        continue;
      }

      seenIds.add(normalizedId);
      validRows.push({ row: rowNumber, data });
    }

    const existingIds = new Set(
      (
        await Employee.find({
          employeeId: {
            $in: validRows.map(({ data }) => data.employeeId),
          },
        })
          .select("employeeId")
          .lean()
      ).map((employee) => employee.employeeId.toLowerCase())
    );

    for (const { row, data } of validRows) {
      if (existingIds.has(data.employeeId.toLowerCase())) {
        results.push({
          row,
          employeeId: data.employeeId,
          success: false,
          message: "Employee ID already exists",
        });
        continue;
      }

      try {
        await Employee.create({
          employeeId: data.employeeId,
          firstName: data.firstName,
          lastName: data.lastName,
          employmentStatus: "Active",
        });

        results.push({
          row,
          employeeId: data.employeeId,
          success: true,
          message: "Employee created successfully",
        });
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          const mongoError = error as {
            code?: number;
            keyPattern?: Record<string, number>;
            keyValue?: Record<string, unknown>;
            message?: string;
          };

          console.error("BULK UPLOAD DUPLICATE KEY DETAILS:", {
            employeeId: data.employeeId,
            code: mongoError.code,
            keyPattern: mongoError.keyPattern,
            keyValue: mongoError.keyValue,
            message: mongoError.message,
            database: Employee.db.name,
            collection: Employee.collection.name,
          });

          results.push({
            row,
            employeeId: data.employeeId,
            success: false,
            message:
              "Duplicate key detected. Check server terminal for details.",
          });

          continue;
        }

        console.error(`Bulk employee row ${row} error:`, error);

        results.push({
          row,
          employeeId: data.employeeId,
          success: false,
          message: "Failed to create employee",
        });
      }
    }

    const successful = results.filter((result) => result.success).length;
    const failed = results.length - successful;

    return NextResponse.json(
      {
        success: failed === 0,
        message: `${successful} employees created, ${failed} failed`,
        summary: {
          total: rows.length,
          successful,
          failed,
        },
        results: results.sort((a, b) => a.row - b.row),
      },
      { status: successful > 0 ? 201 : 400 }
    );
  } catch (error) {
    console.error("Bulk employee creation error:", error);
    return jsonError("Failed to process bulk employee upload", 500);
  }
}
