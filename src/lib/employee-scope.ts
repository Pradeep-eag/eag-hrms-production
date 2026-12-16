import { employeeReadScope } from "@/lib/employee-access";
import type { SessionUser } from "@/lib/session";
import Employee from "@/models/Employee";

// Records about employees (attendance, leave) follow employee visibility: HR sees everyone, a
// manager sees their team and themselves, an employee sees only themselves.
// Returns a MongoDB filter on the `employee` field, or null for "no access".
export async function employeeFieldScope(
  user: SessionUser
): Promise<Record<string, unknown> | null> {
  const scope = employeeReadScope(user);
  if (!scope) return null;
  if (Object.keys(scope).length === 0) return {};

  const ids = await Employee.find(scope).distinct("_id");
  return { employee: { $in: ids } };
}
