"use client";

import { useState } from "react";
import { useCan } from "@/components/CurrentUserProvider";
import { Alert, Card, PageContainer, PageHeader } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { ROLE_LABELS } from "@/lib/permissions";
import { HOLIDAY_ACCESS_ROLES, type HolidayAccess, type HolidayAccessRole } from "@/lib/role-access";
import { useApiData } from "@/lib/use-api-data";

// HR and Super Admin settings
export default function SettingsPage() {
  const can = useCan();
  const { data, error: loadError, reload } = useApiData<{ access: HolidayAccess }>("/api/settings/holiday-access");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!can("settings.manage")) {
    return (
      <PageContainer>
        <Alert tone="error">Only HR and Super Admin can change settings.</Alert>
      </PageContainer>
    );
  }

  async function toggle(role: HolidayAccessRole) {
    if (!data) return;
    const next = { ...data.access, [role]: !data.access[role] };
    setError("");
    setNotice("");
    try {
      setBusy(true);
      await apiFetch("/api/settings/holiday-access", { method: "PUT", body: JSON.stringify(next) });
      setNotice(`${ROLE_LABELS[role]}s can ${next[role] ? "now" : "no longer"} add, edit and upload holidays.`);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the setting");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader title="Settings" description="Portal-wide settings. Accessible to HR and Super Admin." />
      <div className="space-y-6">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}

        <Card title="Holiday Calendar Access">
          <div className="p-6 space-y-4">
            <p className="text-sm text-slate-600">
              Who may add, edit, delete and upload holidays (Excel) on the Holidays page. HR and the Super Admin always
              can; everyone can view the calendar. Changes apply straight away.
            </p>
            {!data ? (
              <p className="text-sm text-slate-500">Loading...</p>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {HOLIDAY_ACCESS_ROLES.map((role) => {
                  const on = data.access[role];
                  return (
                    <li key={role} className="flex items-center justify-between gap-4 px-4 py-3">
                      <div>
                        <p className="font-medium text-slate-900">{ROLE_LABELS[role]}</p>
                        <p className="text-sm text-slate-500">{on ? "Can manage and upload holidays" : "Can only view holidays"}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={`Holiday access for ${ROLE_LABELS[role]}`}
                        disabled={busy}
                        onClick={() => toggle(role)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${on ? "bg-blue-800" : "bg-slate-300"}`}
                      >
                        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${on ? "translate-x-5" : "translate-x-0.5"}`} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </PageContainer>
  );
}
