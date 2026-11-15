"use client";

import { useState } from "react";
import {
  Alert,
  Card,
  Field,
  PageContainer,
  PageHeader,
  StatusBadge,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";

type LeaveType = { _id: string; name: string; annualQuota: number; description?: string; isPaid?: boolean; isActive: boolean };

const EMPTY = { id: "", name: "", annualQuota: "", description: "", isPaid: true };

// HR configures leave types and how many days each allows per year (spec 9, 21)
export default function LeaveTypesPage() {
  const { data, error: loadError, reload } = useApiData<{ leaveTypes: LeaveType[] }>("/api/leave-types");
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(action: () => Promise<{ message: string }>) {
    setError("");
    setNotice("");
    try {
      setBusy(true);
      setNotice((await action()).message);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    const body = JSON.stringify({
      name: form.name,
      annualQuota: form.annualQuota === "" ? "" : Number(form.annualQuota),
      description: form.description,
      isPaid: form.isPaid,
    });
    run(async () => {
      const res = await apiFetch<{ message: string }>(form.id ? `/api/leave-types/${form.id}` : "/api/leave-types", {
        method: form.id ? "PUT" : "POST",
        body,
      });
      setForm(EMPTY);
      return res;
    });
  }

  const toggle = (t: LeaveType) =>
    run(() =>
      apiFetch(`/api/leave-types/${t._id}`, { method: "PUT", body: JSON.stringify({ isActive: !t.isActive }) })
    );

  return (
    <PageContainer>
      <PageHeader title="Leave Types" description="Configure leave types and the days each allows per year." />

      <div className="space-y-6">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}

        <Card title={form.id ? "Edit Leave Type" : "Add Leave Type"}>
          <form onSubmit={save} className="p-6 grid grid-cols-1 md:grid-cols-[1.5fr_1fr_2fr_auto_auto] gap-4 items-end">
            <Field label="Name" htmlFor="lt-name" required>
              <input id="lt-name" maxLength={50} placeholder="Casual Leave" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} required />
            </Field>
            <Field label="Days per year" htmlFor="lt-quota" required>
              <input id="lt-quota" type="number" min={0} max={365} step={1} value={form.annualQuota} onChange={(e) => setForm({ ...form, annualQuota: e.target.value })} className={inputClass} required />
            </Field>
            <Field label="Description" htmlFor="lt-desc">
              <input id="lt-desc" maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} />
            </Field>
            <label className="flex items-center gap-2 pb-2.5 text-sm text-slate-700 whitespace-nowrap">
              <input type="checkbox" checked={form.isPaid} onChange={(e) => setForm({ ...form, isPaid: e.target.checked })} className="h-4 w-4 rounded border-slate-300" />
              Paid leave
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={primaryButtonClass}>{form.id ? "Save" : "Add"}</button>
              {form.id && <button type="button" onClick={() => setForm(EMPTY)} className={secondaryButtonClass}>Cancel</button>}
            </div>
          </form>
        </Card>

        <Card title="All Leave Types">
          {!data?.leaveTypes.length ? (
            <p className="p-6 text-sm text-slate-500">No leave types yet. Add Casual, Sick and Earned Leave to get started.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {data.leaveTypes.map((t) => (
                <li key={t._id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1">
                    <p className="font-medium text-slate-900">{t.name} · {t.annualQuota} days/year{t.isPaid === false && <span className="ml-2 text-xs font-medium text-amber-800">Unpaid (loss of pay)</span>}</p>
                    {t.description && <p className="text-sm text-slate-500">{t.description}</p>}
                  </div>
                  <StatusBadge status={t.isActive ? "Active" : "Inactive"} />
                  <div className="flex gap-3 text-sm font-medium">
                    <button
                      type="button"
                      onClick={() => setForm({ id: t._id, name: t.name, annualQuota: String(t.annualQuota), description: t.description ?? "", isPaid: t.isPaid !== false })}
                      className="text-blue-800 hover:underline"
                    >
                      Edit
                    </button>
                    <button type="button" disabled={busy} onClick={() => toggle(t)} className="text-slate-600 hover:underline">
                      {t.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </PageContainer>
  );
}
