import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { AUTH_COOKIE, authCookieOptions, comparePassword, createToken } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";

export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as { email?: unknown; password?: unknown } | null;

    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return jsonError("Email and password are required", 400);
    }

    await connectDB();

    const user = await User.findOne({ email }).select("+password");

    // Same message for "no such user" and "wrong password" so the login form
    // cannot be used to discover which emails have accounts.
    if (!user || !(await comparePassword(password, user.password))) {
      return jsonError("Invalid email or password", 401);
    }

    if (!user.isActive) {
      return jsonError("Your account is inactive", 403);
    }

    const token = createToken({
      userId: user._id.toString(),
      role: user.role,
    });

    const response = NextResponse.json({
      success: true,
      message: "Login successful",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    response.cookies.set(AUTH_COOKIE, token, authCookieOptions());

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return jsonError("Internal server error", 500);
  }
}
