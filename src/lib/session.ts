import { cache } from "react";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { AUTH_COOKIE, verifyToken } from "@/lib/auth";
import {
  getPermissions,
  hasAnyPermission,
  type Permission,
  type Role,
} from "@/lib/permissions";
import User from "@/models/User";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  // The Employee record linked to this login, if any (Super Admin may have none)
  employeeId: string | null;
  permissions: readonly Permission[];
};

// Reads the auth cookie and loads the user from the database.
// The database lookup means a deactivated or logged-out user loses access
// straight away, even if their token has not expired yet.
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

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    employeeId: user.employeeId ? String(user.employeeId) : null,
    permissions: getPermissions(user.role),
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

  if (anyOf.length > 0 && !hasAnyPermission(user.role, anyOf)) {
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
