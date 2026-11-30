
import mongoose from "mongoose";
import { NextResponse } from "next/server";

import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { validateEmployeeInput } from "@/lib/validation";

import Employee from "@/models/Employee";
import EmployeeDetailsChangeRequest from "@/models/EmployeeDetailsChangeRequest";

type RouteContext = {
  params: Promise<{ requestId: string }>;
};

type ReviewAction = "approve" | "reject";

const MAX_REMARKS_LENGTH = 1000;

// Only these exact Employee model paths can be updated through approval.
const ALLOWED_PATHS = new Set([
  "firstName",
  "lastName",
  "dateOfBirth",
  "gender",
  "personalEmail",
  "phoneNumber",
  "presentAddress",
  "permanentAddress",

  "presentAddressDetails.doorNoFloor",
  "presentAddressDetails.mainCross",
  "presentAddressDetails.localityLandmark",
  "presentAddressDetails.city",
  "presentAddressDetails.pinCode",
  "presentAddressDetails.state",

  "permanentAddressDetails.doorNoFloor",
  "permanentAddressDetails.mainCross",
  "permanentAddressDetails.localityLandmark",
  "permanentAddressDetails.city",
  "permanentAddressDetails.pinCode",
  "permanentAddressDetails.state",

  "emergencyContact.contactName",
  "emergencyContact.phoneNumber",
]);

class ReviewConflictError extends Error {}

function isPlainRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function flattenAllowedChanges(
  value: unknown,
  prefix = ""
): Record<string, unknown> {
  if (!isPlainRecord(value)) {
    throw new Error("The stored employee changes are invalid.");
  }

  const flattened: Record<string, unknown> = {};

  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (isPlainRecord(child)) {
      Object.assign(
        flattened,
        flattenAllowedChanges(child, path)
      );
      continue;
    }

    if (!ALLOWED_PATHS.has(path)) {
      throw new Error(
        `The stored request contains an unsupported field: ${path}`
      );
    }

    if (
      child === null ||
      child === undefined ||
      Array.isArray(child)
    ) {
      throw new Error(
        `The stored request contains an invalid value for ${path}.`
      );
    }

    flattened[path] = child;
  }

  return flattened;
}

function normalizeComparableValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }

  if (value instanceof Date) {
    return `date:${value.toISOString()}`;
  }

  return `${typeof value}:${String(value)}`;
}

function normalizePreviousValue(
  path: string,
  value: unknown
): unknown {
  if (value === null || value === undefined) {
    return null;
  }

  if (path === "dateOfBirth") {
    const date = new Date(String(value));

    if (Number.isNaN(date.getTime())) {
      throw new Error(
        "The saved previous date of birth is invalid."
      );
    }

    return date;
  }

  return value;
}

function validatePreviousValues(
  value: unknown
): Record<string, unknown> {
  if (!isPlainRecord(value)) {
    throw new Error(
      "The saved previous employee values are invalid."
    );
  }

  const flattened: Record<string, unknown> = {};

  function visit(
    current: Record<string, unknown>,
    prefix = ""
  ) {
    for (const [key, child] of Object.entries(current)) {
      const path = prefix ? `${prefix}.${key}` : key;

      if (isPlainRecord(child)) {
        visit(child, path);
        continue;
      }

      if (!ALLOWED_PATHS.has(path)) {
        throw new Error(
          `The saved previous values contain an unsupported field: ${path}`
        );
      }

      flattened[path] = child;
    }
  }

  visit(value);
  return flattened;
}

function validateApprovedChanges(
  requestedChanges: Record<string, unknown>
): Record<string, unknown> {
  const employeeInput: Record<string, unknown> = {};
  const structuredAddressPaths = [
    "presentAddressDetails.doorNoFloor",
    "presentAddressDetails.mainCross",
    "presentAddressDetails.localityLandmark",
    "presentAddressDetails.city",
    "presentAddressDetails.pinCode",
    "presentAddressDetails.state",
    "permanentAddressDetails.doorNoFloor",
    "permanentAddressDetails.mainCross",
    "permanentAddressDetails.localityLandmark",
    "permanentAddressDetails.city",
    "permanentAddressDetails.pinCode",
    "permanentAddressDetails.state",
  ];

  const directPaths = [
    "firstName",
    "lastName",
    "dateOfBirth",
    "gender",
    "personalEmail",
    "phoneNumber",
    "presentAddress",
    "permanentAddress",
  ];

  for (const path of directPaths) {
    if (Object.prototype.hasOwnProperty.call(requestedChanges, path)) {
      const value = requestedChanges[path];

      // Pass date of birth as a string so the shared validator
      // can apply its strict YYYY-MM-DD validation.
      employeeInput[path] =
        path === "dateOfBirth" && value instanceof Date
          ? value.toISOString().slice(0, 10)
          : value;
    }
  }

  for (const path of [
    "emergencyContact.contactName",
    "emergencyContact.phoneNumber",
  ]) {
    if (Object.prototype.hasOwnProperty.call(requestedChanges, path)) {
      const key = path.split(".")[1];

      const existing =
        employeeInput.emergencyContact &&
        typeof employeeInput.emergencyContact === "object"
          ? employeeInput.emergencyContact as Record<string, unknown>
          : {};

      employeeInput.emergencyContact = {
        ...existing,
        [key]: requestedChanges[path],
      };
    }
  }

  const validation = validateEmployeeInput(employeeInput, {
    partial: true,
  });

  if (Object.keys(validation.errors).length) {
    throw new Error(
      `Employee details failed approval validation: ${
        Object.entries(validation.errors)
          .map(([field, message]) => `${field}: ${message}`)
          .join("; ")
      }`
    );
  }

  const updates: Record<string, unknown> = {};

  for (const path of directPaths) {
    if (!Object.prototype.hasOwnProperty.call(requestedChanges, path)) {
      continue;
    }

    const validatedValue =
      (validation.data as Record<string, unknown>)[path];

    if (validatedValue === undefined) {
      throw new Error(`Validated value missing for ${path}.`);
    }

    updates[path] = validatedValue;
  }

  const validatedContact = validation.data.emergencyContact;

  for (const path of [
    "emergencyContact.contactName",
    "emergencyContact.phoneNumber",
  ]) {
    if (!Object.prototype.hasOwnProperty.call(requestedChanges, path)) {
      continue;
    }

    const key = path.split(".")[1];
    const value = validatedContact?.[key as keyof typeof validatedContact];

    if (value === undefined) {
      throw new Error(`Validated value missing for ${path}.`);
    }

    updates[path] = value;
  }

  for (const path of structuredAddressPaths) {
    if (!Object.prototype.hasOwnProperty.call(requestedChanges, path)) {
      continue;
    }

    const value = requestedChanges[path];

    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`The structured address value for ${path} is invalid.`);
    }

    const trimmed = value.trim();
    const field = path.split(".").pop()!;

    const maxLength =
      field === "doorNoFloor" ? 100 :
      field === "mainCross" || field === "localityLandmark" ? 150 :
      field === "city" || field === "state" ? 100 :
      10;

    if (trimmed.length > maxLength) {
      throw new Error(`${path} exceeds its maximum length of ${maxLength}.`);
    }

    if (
      field === "pinCode" &&
      !/^[1-9][0-9]{5}$/.test(trimmed)
    ) {
      throw new Error(`${path} must be a valid 6-digit Indian PIN code.`);
    }

    updates[path] = trimmed;
  }

  if (Object.keys(updates).length !== Object.keys(requestedChanges).length) {
    throw new Error("Not all requested employee changes passed validation.");
  }

  return updates;
}
export async function PUT(
  request: Request,
  context: RouteContext
) {
  const auth = await authorize([
    "employee.details.request.review",
  ]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { requestId } = await context.params;

    if (!isValidObjectId(requestId)) {
      return jsonError(
        "Employee details request not found.",
        404
      );
    }

    if (!mongoose.isValidObjectId(auth.user.id)) {
      return jsonError(
        "Your reviewer account could not be verified.",
        403
      );
    }

    if (
      auth.user.role !== "HR" &&
      auth.user.role !== "SUPER_ADMIN"
    ) {
      return jsonError(
        "Only HR and Super Admin can review employee details requests.",
        403
      );
    }

    const body = await readJson(request);

    if (!isPlainRecord(body)) {
      return jsonError(
        "A valid review action is required.",
        400
      );
    }

    const action = body.action;

    if (action !== "approve" && action !== "reject") {
      return jsonError(
        "The review action must be approve or reject.",
        400
      );
    }

    const remarks =
      typeof body.remarks === "string"
        ? body.remarks.trim()
        : "";

    if (remarks.length > MAX_REMARKS_LENGTH) {
      return jsonError(
        "Review remarks cannot exceed 1000 characters.",
        400
      );
    }

    await connectDB();

    const session = await mongoose.startSession();

    let response:
      | { success: true; message: string; status: string }
      | null = null;

    try {
      await session.withTransaction(async () => {
        const changeRequest =
          await EmployeeDetailsChangeRequest.findById(
            requestId
          ).session(session);

        if (!changeRequest) {
          throw new ReviewConflictError(
            "Employee details request not found."
          );
        }

        // A requester must never review their own submission.
        if (
          String(changeRequest.requestedBy) ===
          String(auth.user.id)
        ) {
          throw new ReviewConflictError(
            "You cannot review your own employee details request."
          );
        }

        if (changeRequest.status !== "Pending") {
          throw new ReviewConflictError(
            "This request has already been reviewed."
          );
        }

        const now = new Date();

        if (action === "reject") {
          const updatedRequest =
            await EmployeeDetailsChangeRequest.findOneAndUpdate(
              {
                _id: requestId,
                status: "Pending",
              },
              {
                $set: {
                  status: "Rejected",
                  reviewedBy: new mongoose.Types.ObjectId(
                    auth.user.id
                  ),
                  reviewRemarks: remarks || undefined,
                  reviewedAt: now,
                },
              },
              {
                new: true,
                runValidators: true,
                session,
              }
            );

          if (!updatedRequest) {
            throw new ReviewConflictError(
              "This request has already been reviewed."
            );
          }

          response = {
            success: true,
            message: "Employee details request rejected.",
            status: "Rejected",
          };

          return;
        }

        // Validate the stored request again. Never trust Mixed data
        // simply because it was originally created by our submission API.
        const requestedChanges = flattenAllowedChanges(
          changeRequest.requestedChanges
        );

        if (Object.keys(requestedChanges).length === 0) {
          throw new Error(
            "The request does not contain any valid employee changes."
          );
        }

        const previousValues = validatePreviousValues(
          changeRequest.previousValues
        );

        const requestedPaths = Object.keys(requestedChanges);

        for (const path of requestedPaths) {
          if (!Object.prototype.hasOwnProperty.call(
            previousValues,
            path
          )) {
            throw new Error(
              `The saved previous value is missing for ${path}.`
            );
          }
        }

        const employee = await Employee.findById(
          changeRequest.employee
        ).session(session);

        if (!employee) {
          throw new ReviewConflictError(
            "The employee record linked to this request no longer exists."
          );
        }

        // Revalidate all requested values immediately before approval.
        const validatedChanges = validateApprovedChanges(requestedChanges);
        const updates: Record<string, unknown> = {};

        for (const path of Object.keys(requestedChanges)) {
          const expectedValue = normalizePreviousValue(
            path,
            previousValues[path]
          );

          const currentValue = employee.get(path);

          // Prevent an old pending request from overwriting
          // a value that HR or another authorized process changed.
          if (
            normalizeComparableValue(currentValue) !==
            normalizeComparableValue(expectedValue)
          ) {
            throw new ReviewConflictError(
              `The employee's ${path} field has changed since this request was submitted. Please ask the employee to submit a fresh request.`
            );
          }

          updates[path] = validatedChanges[path];
        }

        const employeeUpdate =
          await Employee.updateOne(
            { _id: employee._id },
            { $set: updates },
            {
              session,
              runValidators: true,
            }
          );

        if (employeeUpdate.matchedCount !== 1) {
          throw new ReviewConflictError(
            "The employee record could not be updated."
          );
        }

        const updatedRequest =
          await EmployeeDetailsChangeRequest.findOneAndUpdate(
            {
              _id: requestId,
              status: "Pending",
            },
            {
              $set: {
                status: "Approved",
                reviewedBy: new mongoose.Types.ObjectId(
                  auth.user.id
                ),
                reviewRemarks: remarks || undefined,
                reviewedAt: now,
              },
            },
            {
              new: true,
              runValidators: true,
              session,
            }
          );

        if (!updatedRequest) {
          throw new ReviewConflictError(
            "This request has already been reviewed."
          );
        }

        response = {
          success: true,
          message:
            "Employee details request approved and employee record updated.",
          status: "Approved",
        };
      });
    } finally {
      await session.endSession();
    }

    if (!response) {
      return jsonError(
        "The employee details request could not be reviewed.",
        500
      );
    }

    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof ReviewConflictError) {
      return jsonError(error.message, 409);
    }

    console.error(
      "Employee details request review failed:",
      error
    );

    return jsonError(
      "Something went wrong while reviewing the employee details request.",
      500
    );
  }
}
