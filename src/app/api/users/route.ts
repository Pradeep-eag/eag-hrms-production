import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { hashPassword } from "@/lib/auth";
import { isDuplicateKeyError, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { isRole } from "@/lib/permissions";
import { canManageRole } from "@/lib/users";
import { generateTempPassword } from "@/lib/temp-password";
import Employee from "@/models/Employee";
import User from "@/models/User";

// GET /api/users  (login accounts; passwords are never returned)
export async function GET() {
  const auth = await authorize(["user.manage"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const users = await User.find()
      .select("name email role isActive employeeId createdAt")
      .populate("employeeId", "employeeId firstName lastName employmentStatus")
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ success: true, users });
  } catch (error) {
    console.error("Get users error:", error);
    return jsonError("Failed to fetch user accounts", 500);
  }
}

// POST /api/users  { employee, role }
// Creates a login for an existing employee. The email and name come from the
// employee record; a temporary password is generated and returned once.
export async function POST(request: Request) {
  const auth = await authorize(["user.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const employeeId = body?.employee;
    const role = body?.role;

    if (!isValidObjectId(employeeId)) return jsonError("Select an employee", 400);
    if (!isRole(role)) return jsonError("Select a role", 400);
    if (!canManageRole(auth.user.role, role)) {
      return jsonError("You cannot create a login with this role", 403);
    }

    await connectDB();

    const employee = await Employee.findById(employeeId).select("firstName lastName email employmentStatus").lean();
    if (!employee) return jsonError("Employee not found", 404);
    if (employee.employmentStatus === "Exited") return jsonError("Exited employees cannot get a login", 400);
    if (!employee.email?.trim()) {
      return jsonError("Add an email address to this employee before creating a login", 400);
    }
    if (await User.exists({ employeeId })) return jsonError("This employee already has a login", 409);
    if (await User.exists({ email: employee.email.toLowerCase() })) {
      return jsonError(`Another login already uses ${employee.email}`, 409);
    }

    const tempPassword = generateTempPassword();
    const user = await User.create({
      name: `${employee.firstName} ${employee.lastName}`,
      email: employee.email,
      password: await hashPassword(tempPassword),
      role,
      employeeId,
    });

    return NextResponse.json(
      {
        success: true,
        message: `Login created for ${user.email}`,
        email: user.email,
        // Shown once to the admin to pass on; only the hash is stored
        tempPassword,
      },
      { status: 201 }
    );
  } catch (error) {
    if (isDuplicateKeyError(error)) return jsonError("A login with this email already exists", 409);
    console.error("Create user error:", error);
    return jsonError("Failed to create login", 500);
  }
}
