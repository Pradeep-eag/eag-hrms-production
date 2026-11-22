import type { SessionUser } from "@/lib/session";
import { canManageRole } from "@/lib/users";
import User from "@/models/User";

// The login email is the employee's official email, so changing that email
// moves the login too (same password, sessions stay open). Used by the edit
// form and the bulk details upload so both follow the same rules.

export type LoginMove = { loginId: string; email: string } | null;
type Plan = { move: LoginMove; error?: string; status?: number };

// Checks whether `newEmail` may replace the login email of this employee.
// `move` is null when they have no login or the email is unchanged; `error`
// is set when the change is not allowed.
export async function planLoginEmail(actor: SessionUser, employeeId: string, newEmail: string): Promise<Plan> {
  const login = await User.findOne({ employeeId }).select("email role").lean();
  if (!login || login.email === newEmail) return { move: null };

  if (String(login._id) !== actor.id && !canManageRole(actor.role, login.role)) {
    return { move: null, error: "Only the Super Admin can change the email of an HR or Super Admin login", status: 403 };
  }
  if (await User.exists({ email: newEmail, _id: { $ne: login._id } })) {
    return { move: null, error: "Another login already uses this email", status: 409 };
  }
  return { move: { loginId: String(login._id), email: newEmail } };
}

export async function applyLoginEmail(move: NonNullable<LoginMove>) {
  await User.updateOne({ _id: move.loginId }, { $set: { email: move.email } });
}
