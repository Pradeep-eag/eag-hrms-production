import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { AUTH_COOKIE, authCookieOptions, verifyToken } from "@/lib/auth";
import { releaseSuperAdminSession } from "@/lib/super-admin-session";
import User from "@/models/User";

export async function POST() {
  const cookieStore = await cookies();
  const payload = verifyToken(cookieStore.get(AUTH_COOKIE)?.value);

  if (payload) {
    try {
      await connectDB();

      if (payload.role === "SUPER_ADMIN") {
        // Deleting the exact session invalidates this JWT.
        // Do not increment tokenVersion: a new login may already have started.
        if (payload.sessionId) {
          await releaseSuperAdminSession(
            payload.userId,
            payload.sessionId
          );
        }
      } else {
        // Preserve existing behaviour for all other roles.
        await User.updateOne(
          { _id: payload.userId },
          { $inc: { tokenVersion: 1 } }
        );
      }
    } catch (error) {
      console.error("Logout error:", error);
    }
  }

  const response = NextResponse.json({
    success: true,
    message: "Logged out",
  });

  response.cookies.set(AUTH_COOKIE, "", authCookieOptions(0));

  return response;
}
