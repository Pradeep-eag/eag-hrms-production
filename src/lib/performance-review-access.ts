import { employeeReadScope } from "@/lib/employee-access";
import { employeeFieldScope } from "@/lib/employee-scope";
import type { SessionUser } from "@/lib/session";
import Employee from "@/models/Employee";

// MongoDB filter for the reviews this user may write (create, edit, share,
// delete drafts): employees in their scope (HR: everyone, manager: direct
// reports) except themselves. null = none.
export async function reviewWriteFilter(user: SessionUser): Promise<Record<string, unknown> | null> {
  if (!user.permissions.includes("performance.review.write")) return null;
  const scope = await employeeFieldScope(user);
  if (!scope) return null;
  const notSelf = user.employeeId ? [{ employee: { $ne: user.employeeId } }] : [];
  return { $and: [scope, ...notSelf] };
}

// Reviews about the user themselves that they may see: shared ones only
// (a draft is still being written).
export function ownReviewFilter(user: SessionUser): Record<string, unknown> | null {
  if (!user.employeeId || !user.permissions.includes("performance.review.read.self")) return null;
  return { employee: user.employeeId, status: { $ne: "Draft" } };
}

// Can this user start a review of the given employee?
export async function canReviewEmployee(user: SessionUser, employeeId: string) {
  if (!user.permissions.includes("performance.review.write")) return false;
  if (user.employeeId === employeeId) return false;
  const scope = employeeReadScope(user);
  if (!scope) return false;
  return Boolean(
    await Employee.exists({ $and: [scope, { _id: employeeId }, { employmentStatus: { $ne: "Exited" } }] })
  );
}
