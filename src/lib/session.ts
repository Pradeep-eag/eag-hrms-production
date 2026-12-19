import { cache } from "react";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { AUTH_COOKIE, verifyToken } from "@/lib/auth";
import { getPermissions, type Permission, type Role } from "@/lib/permissions";
import { applyHolidayAccess, holidayAccessApplies } from "@/lib/role-access";
import { getHolidayAccess } from "@/lib/settings-store";
import { isSuperAdminSessionValid } from "@/lib/super-admin-session";
import User from "@/models/User";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  // The Employee record linked to this login, if any (Super Admin may have none)
  employeeId: string | null;
  permissions: readonly Permission[];
  // Present only for Super Admin sessions.
  sessionId?: string;
};

// Reads the auth cookie and loads the user from the database.
// The database lookup means a deactivated or logged-out user loses access
// straight away, even if their token has not expired yet.
// Super Admin requests additionally require the exact active database session.
// `cache` makes the layout and the page share one lookup per request.
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const payload = verifyToken(cookieStore.get(AUTH_COOKIE)?.value);

  if (!payload) return null;

  await connectDB();

  const user = await User.findById(payload.userId).lean();

  if (!user || !user.isActive) return null;

  // Token issued before the last logout
  if ((user.tokenVersion ?? 0) !== payload.tokenVersion) return null;

  // Only one active browser session is permitted for each Super Admin account.
  // A missing, expired, or replaced session invalidates this token.
  if (user.role === "SUPER_ADMIN") {
    if (!payload.sessionId) return null;

    const valid = await isSuperAdminSessionValid(
      String(user._id),
      payload.sessionId
    );

    if (!valid) return null;
  }

  // Holiday access for Managers / Team Managers is switched on or off by the
  // Super Admin (Settings page), so it is read on every request.
  let permissions = getPermissions(user.role);
  if (holidayAccessApplies(user.role)) {
    permissions = applyHolidayAccess(user.role, permissions, await getHolidayAccess());
  }

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    employeeId: user.employeeId ? String(user.employeeId) : null,
    permissions,
    ...(user.role === "SUPER_ADMIN" && payload.sessionId
      ? { sessionId: payload.sessionId }
      : {}),
  };
});

type AuthorizeResult =
  | { ok: true; user: SessionUser }
  | { ok: false; response: NextResponse };

// Use at the top of every protected route handler:
//
//   const auth = await authorize(["employee.create"]);
//   if (!auth.ok) return auth.response;
//
// With a list of permissions, the user needs at least one of them.
// With no list, any logged-in user passes.
export async function authorize(
  anyOf: readonly Permission[] = []
): Promise<AuthorizeResult> {
  const user = await getSessionUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: "Please log in to continue" },
        { status: 401 }
      ),
    };
  }

  // user.permissions, not the role's fixed list: it includes the Super Admin's settings
  if (anyOf.length > 0 && !anyOf.some((p) => user.permissions.includes(p))) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: "You do not have permission to do this" },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user };
}
