import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import LoginAttempt from "@/models/LoginAttempt";
import {
  AUTH_COOKIE,
  authCookieOptions,
  comparePassword,
  createToken,
} from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { acquireSuperAdminSession, releaseSuperAdminSession } from "@/lib/super-admin-session";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export async function POST(request: Request) {
  let acquiredSession: { userId: string; sessionId: string } | null = null;

  try {
    const body = (await readJson(request)) as { email?: unknown; password?: unknown } | null;

    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return jsonError("Email and password are required", 400);
    }

    await connectDB();

    // Stop password guessing: after too many failures the email is locked for a
    // while. This applies to unknown emails too, so it does not reveal which exist.
    const attempt = await LoginAttempt.findOne({ email }).lean();
    if (attempt?.lockedUntil && attempt.lockedUntil > new Date()) {
      const minutes = Math.ceil((attempt.lockedUntil.getTime() - Date.now()) / 60000);
      return jsonError(
        `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
        429
      );
    }

    const user = await User.findOne({ email }).select("+password");

    // Same message for "no such user" and "wrong password" so the login form
    // cannot be used to discover which emails have accounts.
    if (!user || !(await comparePassword(password, user.password))) {
      await recordFailure(email);
      return jsonError("Invalid email or password", 401);
    }

    if (!user.isActive) {
      return jsonError("Your account is inactive", 403);
    }

    // Only Super Admin accounts are restricted to one active browser session.
    let sessionId: string | undefined;

    if (user.role === "SUPER_ADMIN") {
      const acquired = await acquireSuperAdminSession(user._id.toString());

      if (!acquired) {
        return jsonError("A user has already accessed this account", 409);
      }

      sessionId = acquired.sessionId;
      acquiredSession = {
        userId: user._id.toString(),
        sessionId: acquired.sessionId,
      };
    }

    await LoginAttempt.deleteOne({ email });

    const token = createToken({
      userId: user._id.toString(),
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
      ...(sessionId ? { sessionId } : {}),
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
    // If login fails after acquiring the lock, release only that exact lock.
    if (acquiredSession) {
      try {
        await releaseSuperAdminSession(
          acquiredSession.userId,
          acquiredSession.sessionId
        );
      } catch (releaseError) {
        console.error("Failed to release Super Admin session after login error:", releaseError);
      }
    }

    console.error("Login error:", error);
    return jsonError("Internal server error", 500);
  }
}

async function recordFailure(email: string) {
  // $inc is atomic, so parallel guesses are all counted
  const attempt = await LoginAttempt.findOneAndUpdate(
    { email },
    { $inc: { count: 1 } },
    { upsert: true, returnDocument: "after" }
  ).lean();

  if (attempt && attempt.count >= MAX_FAILED_ATTEMPTS) {
    await LoginAttempt.updateOne(
      { email },
      { $set: { count: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60 * 1000) } }
    );
  }
}
