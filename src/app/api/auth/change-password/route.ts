import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import {
  AUTH_COOKIE,
  authCookieOptions,
  comparePassword,
  createToken,
  hashPassword,
} from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { checkNewPassword } from "@/lib/users";
import User from "@/models/User";

// POST /api/auth/change-password  { currentPassword, newPassword }
// Any logged-in user. Other devices are signed out; this browser stays signed in.
export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;

  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const currentPassword =
      typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = body?.newPassword;

    if (!currentPassword) {
      return jsonError("Enter your current password", 400);
    }

    const error = checkNewPassword(newPassword);
    if (error) return jsonError(error, 400);

    if (newPassword === currentPassword) {
      return jsonError("The new password must be different", 400);
    }

    await connectDB();

    const user = await User.findById(auth.user.id)
      .select("+password tokenVersion role")
      .lean();

    if (!user || !(await comparePassword(currentPassword, user.password))) {
      return jsonError("Your current password is incorrect", 400);
    }

    // A Super Admin must retain the exact session that was validated by authorize().
    if (
      user.role === "SUPER_ADMIN" &&
      (!auth.user.sessionId || auth.user.role !== "SUPER_ADMIN")
    ) {
      return jsonError("Your session has expired. Please log in again.", 401);
    }

    const tokenVersion = (user.tokenVersion ?? 0) + 1;

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          password: await hashPassword(newPassword as string),
          tokenVersion,
        },
      }
    );

    const response = NextResponse.json({
      success: true,
      message: "Password changed",
    });

    response.cookies.set(
      AUTH_COOKIE,
      createToken({
        userId: String(user._id),
        role: user.role,
        tokenVersion,
        ...(user.role === "SUPER_ADMIN" && auth.user.sessionId
          ? { sessionId: auth.user.sessionId }
          : {}),
      }),
      authCookieOptions()
    );

    return response;
  } catch (error) {
    console.error("Change password error:", error);
    return jsonError("Failed to change password", 500);
  }
}
