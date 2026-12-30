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
import { applyLoginEmail, planLoginEmail, type LoginMove } from "@/lib/login-email";
import { handleReportingManagerChange } from "@/lib/manager-change";
import Employee from "@/models/Employee";
import User from "@/models/User";
import "@/models/Department";
import "@/models/Designation";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// An exited employee must not keep signing in (or approving their old team's
// leave): switch the login off and end its open sessions.
function disableLogin(employeeId: string) {
  return User.updateMany(
    { employeeId, isActive: true },
    { $set: { isActive: false }, $inc: { tokenVersion: 1 } }
  );
}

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
      return jsonError("Team manager not found", 400, {
        reportingManager: "Select a valid team manager",
      });
    }

    // The login email is the official email, so a change here moves the login
    // too (the password and current sessions stay the same)
    let moveLogin: LoginMove = null;
    if (data.email) {
      const plan = await planLoginEmail(auth.user, id, data.email);
      if (plan.error) return jsonError(plan.error, plan.status ?? 400, { email: plan.error });
      moveLogin = plan.move;
    }

    const update = toMongoUpdate(data as Record<string, unknown>);
    if (Object.keys(update).length === 0) return jsonError("Nothing to update", 400);

    const previous = moveLogin ? await Employee.findById(id).select("email").lean() : null;

    // When HR changes the reporting manager, open requests move to the new manager
    const managerEdited = data.reportingManager !== undefined;
    const before = managerEdited ? await Employee.findById(id).select("reportingManager").lean() : null;

    const employee = await Employee.findByIdAndUpdate(id, update, {
      returnDocument: "after",
      runValidators: true,
    })
      .populate(EMPLOYEE_POPULATE)
      .lean();

    if (!employee) return jsonError("Employee not found", 404);

    if (moveLogin) {
      try {
        await applyLoginEmail(moveLogin);
      } catch (error) {
        // Someone took the address in the meantime: put the employee back so the two stay in step
        if (previous) await Employee.updateOne({ _id: id }, { $set: { email: previous.email } });
        if (isDuplicateKeyError(error)) {
          return jsonError("Another login already uses this email", 409, { email: "Another login already uses this email" });
        }
        throw error;
      }
    }

    if (data.employmentStatus === "Exited") await disableLogin(id);

    let movedNote = "";
    if (managerEdited) {
      try {
        const newManager = (employee.reportingManager as unknown as { _id?: unknown } | null)?._id ?? null;
        const moved = await handleReportingManagerChange(id, before?.reportingManager ?? null, newManager);
        const parts = [
          moved.leaves ? `${moved.leaves} leave request(s)` : "",
          moved.corrections ? `${moved.corrections} attendance correction(s)` : "",
        ].filter(Boolean);
        if (parts.length) movedNote = ` ${parts.join(" and ")} waiting for approval moved to the new manager.`;
      } catch (error) {
        // The manager is already saved and requests follow it; only the follow-up failed
        console.error("Reporting manager change follow-up error:", error);
      }
    }

    return NextResponse.json({
      success: true,
      message: moveLogin
        ? `Employee updated. They now sign in with ${data.email} (same password).`
        : `Employee updated successfully.${movedNote}`.trim(),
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

    await disableLogin(id);

    return NextResponse.json({
      success: true,
      message: "Employee marked as exited and their login switched off. The record has been kept.",
      employee,
    });
  } catch (error) {
    console.error("Exit employee error:", error);
    return jsonError("Failed to update employee", 500);
  }
}