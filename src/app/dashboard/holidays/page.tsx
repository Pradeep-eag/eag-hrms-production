"use client";

import { useState } from "react";
import { useCan } from "@/components/CurrentUserProvider";
import HolidayUpload from "@/components/HolidayUpload";
import {
  Alert,
  Card,
  Field,
  PageContainer,
  PageHeader,
  dangerButtonClass,
  formatDate,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import { istDate } from "@/lib/attendance";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";

type Holiday = { _id: string; date: string; name: string };

// Company holiday calendar: everyone can view; HR, Managers and Team Managers can add, edit,
// delete and upload holidays from Excel (spec 10)
export default function HolidaysPage() {
  const can = useCan();
  const canManage = can("holiday.manage");
  const today = istDate();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const { data, error: loadError, reload } = useApiData<{ holidays: Holiday[] }>(`/api/holidays?year=${year}`);

  const [form, setForm] = useState({ id: "", date: "", name: "" });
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
    const body = JSON.stringify({ date: form.date, name: form.name });
    run(async () => {
      const res = await apiFetch<{ message: string }>(form.id ? `/api/holidays/${form.id}` : "/api/holidays", {
        method: form.id ? "PUT" : "POST",
        body,
      });
      setForm({ id: "", date: "", name: "" });
      return res;
    });
  }

  function remove(h: Holiday) {
    if (!window.confirm(`Delete the holiday "${h.name}" on ${formatDate(h.date)}?`)) return;
    run(() => apiFetch(`/api/holidays/${h._id}`, { method: "DELETE" }));
  }

  const holidays = data?.holidays ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Holiday Calendar"
        description="Company holidays. These days are not counted as leave."
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setYear(year - 1)} className={secondaryButtonClass} aria-label="Previous year">←</button>
            <span className="font-semibold text-slate-900 w-14 text-center">{year}</span>
            <button type="button" onClick={() => setYear(year + 1)} className={secondaryButtonClass} aria-label="Next year">→</button>
          </div>
        }
      />

      <div className="space-y-6">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}

        {canManage && (
          <Card title={form.id ? "Edit Holiday" : "Add Holiday"}>
            <form onSubmit={save} className="p-6 grid grid-cols-1 md:grid-cols-[1fr_2fr_auto] gap-4 items-end">
              <Field label="Date" htmlFor="hd-date" required>
                <input id="hd-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} required />
              </Field>
              <Field label="Name" htmlFor="hd-name" required>
                <input id="hd-name" maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} required />
              </Field>
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className={primaryButtonClass}>{form.id ? "Save" : "Add"}</button>
                {form.id && (
                  <button type="button" onClick={() => setForm({ id: "", date: "", name: "" })} className={secondaryButtonClass}>Cancel</button>
                )}
              </div>
            </form>
          </Card>
        )}

        {canManage && <HolidayUpload year={year} holidays={holidays} onSaved={reload} />}

        <Card title={`Holidays in ${year}`}>
          {holidays.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No holidays added for {year}.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {holidays.map((h) => (
                <li key={h._id} className={`px-6 py-4 flex items-center gap-4 ${h.date < today ? "opacity-60" : ""}`}>
                  <div className="w-28 shrink-0 text-sm font-semibold text-blue-800">{formatDate(h.date)}</div>
                  <div className="flex-1 text-slate-900">{h.name}</div>
                  {canManage && (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setForm({ id: h._id, date: h.date, name: h.name })} className="text-sm font-medium text-blue-800 hover:underline">
                        Edit
                      </button>
                      <button type="button" disabled={busy} onClick={() => remove(h)} className={`${dangerButtonClass} !px-3 !py-1`}>
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </PageContainer>
  );
}
