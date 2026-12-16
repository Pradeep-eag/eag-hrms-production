"use client";

import Link from "next/link";
import { useState } from "react";
import { useCurrentUser } from "@/components/CurrentUserProvider";
import { Alert, Card, StatusBadge, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { ROLE_LABELS, type Role } from "@/lib/permissions";
import { assignableRoles, canManageRole } from "@/lib/users";
import { useApiData } from "@/lib/use-api-data";

type UserRow = { _id: string; email: string; role: Role; isActive: boolean; employeeId: { _id: string } | null };

// On an employee's profile (for HR / Super Admin): does this person have a
// login? Create one, or reset its password, and show the temporary password
// right here. Adding an employee does not create a login by itself.
export default function EmployeeLoginCard({ employeeId, exited }: { employeeId: string; exited: boolean }) {
  const me = useCurrentUser();
  const roles = assignableRoles(me.role);
  const { data, error: loadError, loading, reload } = useApiData<{ users: UserRow[] }>("/api/users");
  const login = data?.users.find((u) => u.employeeId?._id === employeeId) ?? null;

  const [role, setRole] = useState<Role>("EMPLOYEE");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState<{ email: string; tempPassword: string } | null>(null);

  async function run(request: () => Promise<{ email?: string; tempPassword?: string }>) {
    setError("");
    setIssued(null);
    try {
      setBusy(true);
      const res = await request();
      if (res.email && res.tempPassword) setIssued({ email: res.email, tempPassword: res.tempPassword });
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const create = () =>
    run(() => apiFetch("/api/users", { method: "POST", body: JSON.stringify({ employee: employeeId, role }) }));

  function reset() {
    if (!login || !window.confirm(`Reset the password for ${login.email}? They will be signed out and need the new password.`)) return;
    run(() => apiFetch(`/api/users/${login._id}`, { method: "PUT", body: JSON.stringify({ resetPassword: true }) }));
  }

  return (
    <Card title="Login Access" className="mt-6">
      <div className="p-5 space-y-4">
        {issued && (
          <Alert tone="info">
            <p className="font-medium">Temporary password for {issued.email}:</p>
            <p className="mt-1 font-mono text-base tracking-wide select-all">{issued.tempPassword}</p>
            <p className="mt-1">Copy it now and share it with them privately. It is shown only once; they should change it from My Account after signing in.</p>
          </Alert>
        )}
        {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}

        {loading && !data ? (
          <p className="text-sm text-slate-500">Checking login...</p>
        ) : login ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="flex-1 text-sm text-slate-700">
              Signs in as <span className="font-medium text-slate-900">{login.email}</span> · {ROLE_LABELS[login.role]}
            </p>
            <StatusBadge status={login.isActive ? "Active" : "Inactive"} />
            {canManageRole(me.role, login.role) && (
              <button type="button" disabled={busy} onClick={reset} className={secondaryButtonClass}>
                {busy ? "Resetting..." : "Reset Password"}
              </button>
            )}
          </div>
        ) : exited ? (
          <p className="text-sm text-slate-500">This employee has exited and has no login.</p>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <p className="flex-1 text-sm text-slate-700">
              <span className="font-medium text-amber-800">No login yet.</span> This employee cannot sign in until you create one.
            </p>
            <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={`${inputClass} sm:!w-44`}>
              {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
            <button type="button" disabled={busy} onClick={create} className={primaryButtonClass}>
              {busy ? "Creating..." : "Create Login"}
            </button>
          </div>
        )}
        <p className="text-xs text-slate-500">
          All logins are listed under <Link href="/dashboard/users" className="text-blue-800 hover:underline">User Accounts</Link>.
        </p>
      </div>
    </Card>
  );
}
