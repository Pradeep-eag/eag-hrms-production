import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { AUTH_COOKIE, authCookieOptions, verifyToken } from "@/lib/auth";
import User from "@/models/User";

export async function POST() {
  const cookieStore = await cookies();
  const payload = verifyToken(cookieStore.get(AUTH_COOKIE)?.value);

  if (payload) {
    try {
      await connectDB();
      // Invalidate this token everywhere, not just in this browser: a copied
      // cookie stops working too. (This also logs the user out on other devices.)
      await User.updateOne({ _id: payload.userId }, { $inc: { tokenVersion: 1 } });
    } catch (error) {
      // Still clear the cookie below even if the database is unreachable
      console.error("Logout error:", error);
    }
  }

  const response = NextResponse.json({
    success: true,
    message: "Logged out",
  });

  // Overwrite the cookie with an empty value that expires immediately
  response.cookies.set(AUTH_COOKIE, "", authCookieOptions(0));

  return response;
}
