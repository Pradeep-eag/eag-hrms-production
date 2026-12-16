"use client";

import { useState } from "react";
import { useCurrentUser } from "@/components/CurrentUserProvider";
import {
  Alert,
  Card,
  Field,
  PageContainer,
  PageHeader,
  StatusBadge,
  inputClass,
  primaryButtonClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { ROLE_LABELS, type Role } from "@/lib/permissions";
import { assignableRoles, canManageRole } from "@/lib/users";
import { useApiData } from "@/lib/use-api-data";

type EmployeeRef = { _id: string; employeeId: string; firstName: string; lastName: string; employmentStatus: string };
type UserRow = { _id: string; name: string; email: string; role: Role; isActive: boolean; employeeId: EmployeeRef | null };
type EmployeeOption = { _id: string; employeeId: string; firstName: string; lastName: string; email: string; employmentStatus: string };

// Login accounts: HR creates logins for employees, changes roles, deactivates
// accounts and resets passwords. Only the Super Admin manages HR logins.
export default function UsersPage() {
  const me = useCurrentUser();
  const roles = assignableRoles(me.role);
  const users = useApiData<{ users: UserRow[] }>("/api/users");
  // shortcut: loads the first 100 employees only; switch to a search box past that size
  const employees = useApiData<{ employees: EmployeeOption[] }>("/api/employees?limit=100");

  const [form, setForm] = useState({ employee: "", role: "EMPLOYEE" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // The temporary password is shown once, right after it is generated
  const [issued, setIssued] = useState<{ email: string; tempPassword: string } | null>(null);

  const withLogin = new Set((users.data?.users ?? []).map((u) => u.employeeId?._id).filter(Boolean));
  const candidates = (employees.data?.employees ?? []).filter(
    (e) => !withLogin.has(e._id) && e.employmentStatus !== "Exited"
  );

  async function run(action: () => Promise<{ message: string; email?: string; tempPassword?: string }>) {
    setError("");
    setNotice("");
    setIssued(null);
    try {
      setBusy(true);
      const res = await action();
      setNotice(res.message);
      if (res.tempPassword && res.email) setIssued({ email: res.email, tempPassword: res.tempPassword });
      users.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  function create(event: React.FormEvent) {
    event.preventDefault();
    run(async () => {
      const res = await apiFetch<{ message: string; email: string; tempPassword: string }>("/api/users", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setForm({ employee: "", role: "EMPLOYEE" });
      return res;
    });
  }

  const update = (u: UserRow, change: Record<string, unknown>) =>
    run(() => apiFetch(`/api/users/${u._id}`, { method: "PUT", body: JSON.stringify(change) }));

  function resetPassword(u: UserRow) {
    if (!window.confirm(`Reset the password for ${u.email}? They will be signed out and need the new password.`)) return;
    update(u, { resetPassword: true });
  }

  function toggleActive(u: UserRow) {
    if (u.isActive && !window.confirm(`Deactivate ${u.email}? They will be signed out and cannot log in.`)) return;
    update(u, { isActive: !u.isActive });
  }

  return (
    <PageContainer>
      <PageHeader title="User Accounts" description="Create logins for employees and manage their access." />

      <div className="space-y-6">
        {notice && <Alert tone="success">{notice}</Alert>}
        {issued && (
          <Alert tone="info">
            <p className="font-medium">Temporary password for {issued.email}:</p>
            <p className="mt-1 font-mono text-base tracking-wide select-all">{issued.tempPassword}</p>
            <p className="mt-1">
              Share it with them privately. It is shown only once; they should change it from My Account after signing in.
            </p>
          </Alert>
        )}
        {(error || users.error) && <Alert tone="error">{error || users.error}</Alert>}

        <Card title="Create a Login">
          <form onSubmit={create} className="p-5 grid grid-cols-1 md:grid-cols-[2fr_1fr_auto] gap-4 items-end">
            <Field label="Employee" htmlFor="u-emp" required>
              <select id="u-emp" value={form.employee} onChange={(e) => setForm({ ...form, employee: e.target.value })} className={inputClass} required>
                <option value="">{candidates.length ? "Select employee" : "Every employee already has a login"}</option>
                {candidates.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.firstName} {e.lastName} ({e.employeeId}) · {e.email}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Role" htmlFor="u-role" required>
              <select id="u-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={inputClass}>
                {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </Field>
            <button type="submit" disabled={busy || !form.employee} className={primaryButtonClass}>Create Login</button>
          </form>
          <p className="px-5 pb-4 -mt-1 text-xs text-slate-500">
            The login email is the employee&apos;s official email. A temporary password is generated for you to pass on.
          </p>
        </Card>

        <Card title="All Logins">
          {!users.data?.users.length ? (
            <p className="p-5 text-sm text-slate-500">{users.loading ? "Loading..." : "No logins yet."}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    {["Name", "Email", "Employee", "Role", "Status", ""].map((h) => (
                      <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
                  {users.data.users.map((u) => {
                    const manageable = canManageRole(me.role, u.role);
                    const isSelf = u._id === me.id;
                    return (
                      <tr key={u._id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                          {u.name}{isSelf && <span className="ml-2 text-xs text-slate-400">(you)</span>}
                        </td>
                        <td className="px-5 py-3">{u.email}</td>
                        <td className="px-5 py-3 whitespace-nowrap">{u.employeeId ? u.employeeId.employeeId : "—"}</td>
                        <td className="px-5 py-3">
                          {manageable && !isSelf ? (
                            <select
                              aria-label={`Role for ${u.email}`}
                              value={u.role}
                              disabled={busy}
                              onChange={(e) => update(u, { role: e.target.value })}
                              className={`${inputClass} !w-auto !py-1`}
                            >
                              {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                            </select>
                          ) : (
                            ROLE_LABELS[u.role]
                          )}
                        </td>
                        <td className="px-5 py-3"><StatusBadge status={u.isActive ? "Active" : "Inactive"} /></td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {manageable && (
                            <div className="flex justify-end gap-4 font-medium">
                              <button type="button" disabled={busy} onClick={() => resetPassword(u)} className="text-blue-800 hover:underline">
                                Reset password
                              </button>
                              {!isSelf && (
                                <button type="button" disabled={busy} onClick={() => toggleActive(u)} className={u.isActive ? "text-red-700 hover:underline" : "text-slate-700 hover:underline"}>
                                  {u.isActive ? "Deactivate" : "Activate"}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </PageContainer>
  );
}
