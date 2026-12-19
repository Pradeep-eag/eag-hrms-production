import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { hashPassword } from "@/lib/auth";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { isRole } from "@/lib/permissions";
import { canManageRole } from "@/lib/users";
import { generateTempPassword } from "@/lib/temp-password";
import Employee from "@/models/Employee";
import User from "@/models/User";
import SuperAdminSession from "@/models/SuperAdminSession";

type RouteContext = { params: Promise<{ id: string }> };

// PUT /api/users/:id  { role?, isActive?, resetPassword?: true }
// Deactivating or resetting a password signs the user out everywhere.
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["user.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Login not found", 404);

    const body = (await readJson(request)) as Record<string, unknown> | null;
    const { role, isActive, resetPassword } = body ?? {};

    await connectDB();

    const user = await User.findById(id)
      .select("role isActive email employeeId")
      .lean();

    // HR cannot see past this point for HR / Super Admin logins.
    if (!user || !canManageRole(auth.user.role, user.role)) {
      return jsonError("Login not found", 404);
    }

    const isSelf = id === auth.user.id;
    const set: Record<string, unknown> = {};
    let signOut = false;
    let tempPassword: string | undefined;

    if (role !== undefined) {
      if (!isRole(role) || !canManageRole(auth.user.role, role)) {
        return jsonError("You cannot assign this role", 403);
      }
      if (isSelf) return jsonError("You cannot change your own role", 400);

      set.role = role;
      signOut = true;
    }

    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return jsonError("Invalid active flag", 400);
      }

      if (isSelf && !isActive) {
        return jsonError("You cannot deactivate your own login", 400);
      }

      if (
        isActive &&
        user.employeeId &&
        (await Employee.exists({
          _id: user.employeeId,
          employmentStatus: "Exited",
        }))
      ) {
        return jsonError(
          "This employee has exited. Change their status before switching the login back on.",
          400
        );
      }

      set.isActive = isActive;
      if (!isActive) signOut = true;
    }

    if (resetPassword === true) {
      tempPassword = generateTempPassword();
      set.password = await hashPassword(tempPassword);
      signOut = true;
    }

    if (Object.keys(set).length === 0) {
      return jsonError("Nothing to update", 400);
    }

    await User.updateOne(
      { _id: id },
      { $set: set, ...(signOut ? { $inc: { tokenVersion: 1 } } : {}) }
    );

    // If this account was a Super Admin, remove its active-session record
    // whenever this operation signs it out or changes its role.
    if (user.role === "SUPER_ADMIN" && signOut) {
      await SuperAdminSession.deleteOne({ userId: id });
    }

    return NextResponse.json({
      success: true,
      message: tempPassword ? `Password reset for ${user.email}` : "Login updated",
      ...(tempPassword ? { email: user.email, tempPassword } : {}),
    });
  } catch (error) {
    console.error("Update user error:", error);
    return jsonError("Failed to update login", 500);
  }
}
