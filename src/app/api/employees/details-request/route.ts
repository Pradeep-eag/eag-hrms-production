import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { escapeRegex, jsonError } from "@/lib/api";
import User from "@/models/User";
import Employee from "@/models/Employee";
import EmployeeDetailsChangeRequest from "@/models/EmployeeDetailsChangeRequest";
import EmployeePersonalWorkbook from "@/models/EmployeePersonalWorkbook";
import {
  parseEmployeeDetailsWorkbook,
} from "@/lib/employee-details-request-parser";
import {
  storeEmployeeDetailsWorkbook,
  employeeDetailsWorkbookBucket,
} from "@/lib/employee-details-workbooks";

// 4 MB keeps uploads under hosting request limits (Vercel accepts at most 4.5 MB)
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;
const MAX_PAGE_SIZE = 100;

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const EMPLOYEE_DETAILS_REQUEST_STATUSES = [
  "Pending",
  "Approved",
  "Rejected",
] as const;

function sanitizeFileName(fileName: string): string {
  const sanitized = fileName
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/[\r\n]/g, "_")
    .trim()
    .slice(0, 150);

  return sanitized || "employee-details.xlsx";
}

function asRecord(value: unknown): Record<string, unknown> {
  if (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  ) {
    return value as Record<string, unknown>;
  }

  return {};
}

function snapshotPreviousValues(
  requestedChanges: Record<string, unknown>,
  employeeValues: Record<string, unknown>
): Record<string, unknown> {
  const previousValues: Record<string, unknown> = {};

  for (const [key, requestedValue] of Object.entries(requestedChanges)) {
    const existingValue = employeeValues[key];

    if (
      requestedValue !== null &&
      typeof requestedValue === "object" &&
      !Array.isArray(requestedValue) &&
      !(requestedValue instanceof Date)
    ) {
      previousValues[key] = snapshotPreviousValues(
        requestedValue as Record<string, unknown>,
        asRecord(existingValue)
      );

      continue;
    }

    previousValues[key] =
      existingValue instanceof Date
        ? existingValue.toISOString()
        : existingValue ?? null;
  }

  return previousValues;
}

// GET /api/employees/details-request
// Supports status, q, page and limit query parameters.
export async function GET(request: Request) {
  const auth = await authorize([
    "employee.details.request.read.all",
  ]);

  if (!auth.ok) {
    return auth.response;
  }

  if (!["HR", "SUPER_ADMIN"].includes(auth.user.role)) {
    return jsonError(
      "You do not have permission to view these requests.",
      403
    );
  }

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const filters: Record<string, unknown>[] = [];

    const status = searchParams.get("status")?.trim();

    if (status && status !== "All") {
      if (
        !(EMPLOYEE_DETAILS_REQUEST_STATUSES as readonly string[]).includes(
          status
        )
      ) {
        return jsonError("Invalid request status.", 400);
      }

      filters.push({ status });
    }

    const q = searchParams.get("q")?.trim();

    if (q) {
      const pattern = new RegExp(escapeRegex(q), "i");

      const [employees, users] = await Promise.all([
        Employee.find({
          $or: [
            { employeeId: pattern },
            { firstName: pattern },
            { lastName: pattern },
            { email: pattern },
          ],
        })
          .select("_id")
          .limit(500)
          .lean(),

        User.find({
          $or: [
            { name: pattern },
            { email: pattern },
          ],
        })
          .select("_id")
          .limit(500)
          .lean(),
      ]);

      const employeeIds = employees.map((employee) => employee._id);
      const userIds = users.map((user) => user._id);

      filters.push({
        $or: [
          { originalFileName: pattern },
          ...(employeeIds.length > 0
            ? [{ employee: { $in: employeeIds } }]
            : []),
          ...(userIds.length > 0
            ? [{ requestedBy: { $in: userIds } }]
            : []),
        ],
      });
    }

    const parsedPage = Number(searchParams.get("page")) || 1;
    const parsedLimit = Number(searchParams.get("limit")) || 20;

    const page = Math.max(1, Math.floor(parsedPage));

    const limit = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Math.floor(parsedLimit))
    );

    const where =
      filters.length === 0
        ? {}
        : filters.length === 1
          ? filters[0]
          : { $and: filters };

    const [requests, total] = await Promise.all([
      EmployeeDetailsChangeRequest.find(where)
        .select(
          "-previousValues -originalWorkbookFileId -originalFileSha256"
        )
        .populate("employee", "employeeId firstName lastName email")
        .populate("requestedBy", "name email role")
        .populate("reviewedBy", "name email role")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      EmployeeDetailsChangeRequest.countDocuments(where),
    ]);

    return NextResponse.json(
      {
        success: true,
        requests,
        total,
        page,
        limit,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error("Get employee details requests error:", error);

    return jsonError(
      "Failed to fetch employee details change requests.",
      500
    );
  }
}

// POST /api/employees/details-request
// Submits an employee details change request and updates
// the employee's pointer to their latest personal workbook.
export async function POST(request: Request) {
  let uploadedWorkbookFileId: string | null = null;
  let requestCreated = false;

  try {
    const auth = await authorize([
      "employee.details.request.submit.self",
    ]);

    if (!auth.ok) {
      return auth.response;
    }

    if (auth.user.role !== "EMPLOYEE") {
      return jsonError(
        "Only employees can submit employee details change requests.",
        403
      );
    }

    if (!auth.user.employeeId) {
      return jsonError(
        "Your account is not linked to an employee record.",
        400
      );
    }

    if (!mongoose.isValidObjectId(auth.user.employeeId)) {
      return jsonError(
        "Your employee account link is invalid. Please contact HR.",
        400
      );
    }

    if (!mongoose.isValidObjectId(auth.user.id)) {
      return jsonError(
        "Your user account could not be verified.",
        400
      );
    }

    const contentLength = Number(
      request.headers.get("content-length") || 0
    );

    if (
      contentLength >
      MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES
    ) {
      return jsonError(
        "The workbook is too large. The maximum upload size is 4 MB.",
        413
      );
    }

    const formData = await request.formData().catch(() => null);

    if (!formData) {
      return jsonError(
        "The upload request could not be read. Please try again.",
        400
      );
    }

    const file = formData.get("file");

    if (!(file instanceof File)) {
      return jsonError(
        "Please select an Excel workbook to upload.",
        400
      );
    }

    if (file.size === 0) {
      return jsonError(
        "The selected workbook is empty.",
        400
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return jsonError(
        "The workbook is too large. The maximum upload size is 4 MB.",
        413
      );
    }

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      return jsonError(
        "Only .xlsx Excel workbooks are accepted.",
        400
      );
    }

    if (file.type && file.type !== XLSX_CONTENT_TYPE) {
      return jsonError(
        "The uploaded file does not have a supported Excel workbook content type.",
        400
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());

    if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) {
      return jsonError(
        "The uploaded workbook is empty or exceeds the 4 MB limit.",
        400
      );
    }

    let parsedWorkbook;

    try {
      parsedWorkbook = parseEmployeeDetailsWorkbook(bytes);
    } catch (error) {
      return jsonError(
        error instanceof Error
          ? error.message
          : "The uploaded workbook could not be validated.",
        400
      );
    }

    if (Object.keys(parsedWorkbook.errors).length > 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Please correct the highlighted workbook fields and upload it again.",
          errors: parsedWorkbook.errors,
        },
        { status: 400 }
      );
    }

    await connectDB();

    // Employee identity comes only from the authenticated session.
    // The Employee ID column inside the uploaded workbook is never used.
    const employee = await Employee.findById(
      auth.user.employeeId
    );

    if (!employee) {
      return jsonError(
        "Your linked employee record could not be found. Please contact HR.",
        404
      );
    }

    const employeeObjectId = new mongoose.Types.ObjectId(
      auth.user.employeeId
    );

    const userObjectId = new mongoose.Types.ObjectId(
      auth.user.id
    );

    const requestedChanges = parsedWorkbook.requestedChanges;

    const previousValues = snapshotPreviousValues(
      requestedChanges,
      employee.toObject() as unknown as Record<string, unknown>
    );

    const originalFileName = sanitizeFileName(file.name);

    const sha256 = createHash("sha256")
      .update(bytes)
      .digest("hex");

    uploadedWorkbookFileId = await storeEmployeeDetailsWorkbook(
      bytes,
      {
        employee: auth.user.employeeId,
        requestedBy: auth.user.id,
        originalFileName,
        contentType: XLSX_CONTENT_TYPE,
        size: bytes.length,
        sha256,
      }
    );

    const workbookObjectId = new mongoose.Types.ObjectId(
      uploadedWorkbookFileId
    );

    const createdRequest =
      await EmployeeDetailsChangeRequest.create({
        employee: employeeObjectId,
        requestedChanges,
        previousValues,
        requestedBy: userObjectId,
        submittedByRole: auth.user.role,

        originalWorkbookFileId: workbookObjectId,
        originalFileName,
        originalFileSize: bytes.length,
        originalContentType: XLSX_CONTENT_TYPE,
        originalFileSha256: sha256,

        status: "Pending",
      });

    // The workbook is now permanently referenced by the HR request.
    // Never delete it if a later personal-workbook update fails.
    requestCreated = true;
    uploadedWorkbookFileId = null;

    let personalWorkbookUpdated = true;

    try {
      await EmployeePersonalWorkbook.findOneAndUpdate(
        { employee: employeeObjectId },
        {
          $set: {
            fileId: workbookObjectId,
            originalFileName,
            contentType: XLSX_CONTENT_TYPE,
            size: bytes.length,
            sha256,
            updatedBy: userObjectId,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );
    } catch (personalWorkbookError) {
      personalWorkbookUpdated = false;

      console.error(
        "Employee personal workbook pointer update failed:",
        {
          employeeId: auth.user.employeeId,
          requestId: String(createdRequest._id),
          error: personalWorkbookError,
        }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message:
          "Your employee details change request has been submitted for HR review.",
        requestId: String(createdRequest._id),
        status: createdRequest.status,
        personalWorkbookUpdated,
        personalWorkbookMessage: personalWorkbookUpdated
          ? "Your personal workbook has been saved and is ready for your next visit."
          : "Your HR request was submitted successfully, but your personal workbook could not be refreshed. Please contact HR if this problem continues.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "Employee details change request submission failed:",
      error
    );

    // Only clean up if the HR request was never created.
    // Once created, its original workbook must remain available for audit.
    if (uploadedWorkbookFileId && !requestCreated) {
      try {
        await employeeDetailsWorkbookBucket().delete(
          new mongoose.Types.ObjectId(uploadedWorkbookFileId)
        );
      } catch (cleanupError) {
        console.error(
          "Failed to clean up the unreferenced employee workbook:",
          cleanupError
        );
      }
    }

    return jsonError(
      "Something went wrong while submitting your request. Please try again.",
      500
    );
  }
}
