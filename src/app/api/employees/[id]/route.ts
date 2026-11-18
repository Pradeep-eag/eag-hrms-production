import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, isValidObjectId, jsonError, readJson } from "@/lib/api";
import {
  canSeeSensitive,
  employeeReadScope,
  SENSITIVE_EMPLOYEE_FIELDS,
} from "@/lib/employee-access";
import { toMongoUpdate, validateEmployeeInput } from "@/lib/validation";
import { canManageRole } from "@/lib/users";
import Employee from "@/models/Employee";
import User from "@/models/User";
import "@/models/Department";
import "@/models/Designation";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const EMPLOYEE_POPULATE = [
  { path: "department", select: "name" },
  { path: "designation", select: "name" },
  { path: "reportingManager", select: "firstName lastName employeeId" },
];

// GET /api/employees/:id
export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorize([
    "employee.read.all",
    "employee.read.team",
    "employee.read.self",
  ]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Employee not found", 404);

    await connectDB();

    const scope = employeeReadScope(auth.user);
    // Out-of-scope records return 404, not 403, so users cannot probe which IDs exist
    if (!scope) return jsonError("Employee not found", 404);

    const employee = await Employee.findOne({ $and: [{ _id: id }, scope] })
      .select(canSeeSensitive(auth.user, id) ? {} : SENSITIVE_EMPLOYEE_FIELDS)
      .populate(EMPLOYEE_POPULATE)
      .lean();

    if (!employee) return jsonError("Employee not found", 404);

    return NextResponse.json({ success: true, employee });
  } catch (error) {
    console.error("Get employee error:", error);
    return jsonError("Failed to fetch employee", 500);
  }
}

// PUT /api/employees/:id  (partial update: only the fields sent are changed)
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["employee.update"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Employee not found", 404);

    const body = await readJson(request);
    const { data, errors } = validateEmployeeInput(body, { partial: true });

    // Status changes go through the exit permission, see DELETE below
    if (data.employmentStatus && !auth.user.permissions.includes("employee.exit")) {
      errors.employmentStatus = "You do not have permission to change employment status";
    }

    if (data.reportingManager === id) {
      errors.reportingManager = "An employee cannot report to themselves";
    }

    if (Object.keys(errors).length > 0) {
      return jsonError("Please correct the highlighted fields", 400, errors);
    }

    await connectDB();

    if (data.email && (await Employee.exists({ email: data.email, _id: { $ne: id } }))) {
      return jsonError("An employee with this email already exists", 409, {
        email: "This email is already in use",
      });
    }

    if (data.reportingManager && !(await Employee.exists({ _id: data.reportingManager }))) {
      return jsonError("Reporting manager not found", 400, {
        reportingManager: "Select a valid manager",
      });
    }

    // The login email is the official email, so a change here moves the login
    // too (the password and current sessions stay the same)
    const login = data.email ? await User.findOne({ employeeId: id }).select("email role").lean() : null;
    const moveLogin = login && login.email !== data.email ? login : null;
    if (moveLogin) {
      if (String(moveLogin._id) !== auth.user.id && !canManageRole(auth.user.role, moveLogin.role)) {
        return jsonError("Only the Super Admin can change the email of an HR or Super Admin login", 403, {
          email: "Only the Super Admin can change this login's email",
        });
      }
      if (await User.exists({ email: data.email, _id: { $ne: moveLogin._id } })) {
        return jsonError("Another login already uses this email", 409, { email: "Another login already uses this email" });
      }
    }

    const update = toMongoUpdate(data as Record<string, unknown>);
    if (Object.keys(update).length === 0) return jsonError("Nothing to update", 400);

    const previous = moveLogin ? await Employee.findById(id).select("email").lean() : null;
    const employee = await Employee.findByIdAndUpdate(id, update, {
      returnDocument: "after",
      runValidators: true,
    })
      .populate(EMPLOYEE_POPULATE)
      .lean();

    if (!employee) return jsonError("Employee not found", 404);

    if (moveLogin) {
      try {
        await User.updateOne({ _id: moveLogin._id }, { $set: { email: data.email } });
      } catch (error) {
        // Someone took the address in the meantime: put the employee back so the two stay in step
        if (previous) await Employee.updateOne({ _id: id }, { $set: { email: previous.email } });
        if (isDuplicateKeyError(error)) {
          return jsonError("Another login already uses this email", 409, { email: "Another login already uses this email" });
        }
        throw error;
      }
    }

    return NextResponse.json({
      success: true,
      message: moveLogin
        ? `Employee updated. They now sign in with ${data.email} (same password).`
        : "Employee updated successfully",
      employee,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return jsonError("An employee with this email already exists", 409);
    }
    console.error("Update employee error:", error);
    return jsonError("Failed to update employee", 500);
  }
}

// DELETE /api/employees/:id
// Spec section 15: "Historical employee records must not be deleted simply
// because an employee leaves." So this marks the employee as Exited instead of
// removing the document.
export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await authorize(["employee.exit"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Employee not found", 404);

    await connectDB();

    const employee = await Employee.findByIdAndUpdate(
      id,
      { $set: { employmentStatus: "Exited" } },
      { returnDocument: "after" }
    ).lean();

    if (!employee) return jsonError("Employee not found", 404);

    return NextResponse.json({
      success: true,
      message: "Employee marked as exited. The record has been kept.",
      employee,
    });
  } catch (error) {
    console.error("Exit employee error:", error);
    return jsonError("Failed to update employee", 500);
  }
}
