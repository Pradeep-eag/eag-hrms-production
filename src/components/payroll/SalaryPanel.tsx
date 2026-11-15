"use client";

import { useState } from "react";
import { Alert, DetailItem, Field, formatDate, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { istDate } from "@/lib/attendance";
import { apiFetch } from "@/lib/client-api";
import { MAX_SALARY_LINES, PAYMENT_MODES, formatMoney, salaryTotals, type SalaryLine } from "@/lib/payroll";
import { useApiData } from "@/lib/use-api-data";
import type { SalaryRecord } from "@/components/payroll/types";

type LineDraft = { name: string; amount: string };
type FormState = {
  effectiveFrom: string;
  basic: string;
  allowances: LineDraft[];
  deductions: LineDraft[];
  paymentMode: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
};

const toDraft = (lines: SalaryLine[]) => lines.map((l) => ({ name: l.name, amount: String(l.amount) }));
const toLines = (lines: LineDraft[]) =>
  lines.filter((l) => l.name.trim() || l.amount !== "").map((l) => ({ name: l.name, amount: l.amount === "" ? "" : Number(l.amount) }));
const num = (v: string) => (v === "" || Number.isNaN(Number(v)) ? 0 : Number(v));

// Salary tab of the employee profile: the current structure, its history and,
// for payroll staff, a form to set a new salary from a date
export default function SalaryPanel({ employeeId }: { employeeId: string }) {
  const { data, error: loadError, loading, reload } = useApiData<{
    current: SalaryRecord | null;
    history: SalaryRecord[];
    canEdit: boolean;
  }>(`/api/employees/${employeeId}/salary`);
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (loading && !data) return <p className="text-sm text-slate-500">Loading salary...</p>;
  if (!data) return <Alert tone="error">{loadError || "Could not load salary"}</Alert>;

  const { current, history, canEdit } = data;
  const latest = history[0];

  function startForm() {
    setNotice("");
    setError("");
    setForm({
      effectiveFrom: istDate(),
      basic: latest ? String(latest.basic) : "",
      allowances: latest ? toDraft(latest.allowances) : [{ name: "HRA", amount: "" }],
      deductions: latest ? toDraft(latest.deductions) : [{ name: "Provident Fund", amount: "" }],
      paymentMode: latest?.paymentMode ?? "Bank Transfer",
      bankName: latest?.bankName ?? "",
      accountNumber: latest?.accountNumber ?? "",
      ifsc: latest?.ifsc ?? "",
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    setError("");
    try {
      setBusy(true);
      await apiFetch(`/api/employees/${employeeId}/salary`, {
        method: "POST",
        body: JSON.stringify({
          ...form,
          basic: form.basic === "" ? "" : Number(form.basic),
          allowances: toLines(form.allowances),
          deductions: toLines(form.deductions),
        }),
      });
      setForm(null);
      setNotice("Salary saved. It applies from the effective date; earlier salaries stay in the history.");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save salary");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      {loadError && <Alert tone="error">{loadError}</Alert>}

      {current ? (
        <SalarySummary salary={current} />
      ) : (
        <p className="text-sm text-slate-500">
          {latest ? `The next salary starts on ${formatDate(latest.effectiveFrom)}.` : "No salary has been set yet."}
        </p>
      )}

      {canEdit && !form && (
        <button type="button" onClick={startForm} className={primaryButtonClass}>
          {latest ? "Revise Salary" : "Set Salary"}
        </button>
      )}

      {form && (
        <SalaryForm form={form} setForm={setForm} onSubmit={save} onCancel={() => setForm(null)} busy={busy} error={error} />
      )}

      {history.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-900 mb-2">Salary History</h3>
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  {["Effective From", "Basic", "Gross", "Deductions", "Net", "Set By"].map((h) => (
                    <th key={h} className="px-4 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {history.map((s) => {
                  const t = salaryTotals(s);
                  return (
                    <tr key={s._id}>
                      <td className="px-4 py-2 whitespace-nowrap">
                        {formatDate(s.effectiveFrom)}
                        {s._id === current?._id && <span className="ml-2 text-xs text-emerald-700">current</span>}
                      </td>
                      <td className="px-4 py-2 tabular-nums">{formatMoney(s.basic)}</td>
                      <td className="px-4 py-2 tabular-nums">{formatMoney(t.gross)}</td>
                      <td className="px-4 py-2 tabular-nums">{formatMoney(t.totalDeductions)}</td>
                      <td className="px-4 py-2 tabular-nums font-medium text-slate-900">{formatMoney(t.net)}</td>
                      <td className="px-4 py-2">{s.createdBy?.name ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function SalarySummary({ salary }: { salary: SalaryRecord }) {
  const t = salaryTotals(salary);
  const list = (title: string, lines: SalaryLine[], extra?: SalaryLine) => (
    <div>
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-2">{title}</p>
      <ul className="space-y-1 text-sm">
        {[...(extra ? [extra] : []), ...lines].map((l) => (
          <li key={l.name} className="flex justify-between gap-4">
            <span className="text-slate-600">{l.name}</span>
            <span className="tabular-nums text-slate-900">{formatMoney(l.amount)}</span>
          </li>
        ))}
        {!lines.length && !extra && <li className="text-slate-400">None</li>}
      </ul>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          ["Gross / month", t.gross],
          ["Deductions / month", t.totalDeductions],
          ["Net / month", t.net],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md border border-slate-200 px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{formatMoney(value as number)}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {list("Earnings", salary.allowances, { name: "Basic Salary", amount: salary.basic })}
        {list("Deductions", salary.deductions)}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <DetailItem label="Effective From" value={formatDate(salary.effectiveFrom)} />
        <DetailItem label="Payment Mode" value={salary.paymentMode} />
        {salary.paymentMode === "Bank Transfer" && (
          <>
            <DetailItem label="Bank" value={salary.bankName} />
            <DetailItem label="Account / IFSC" value={`${salary.accountNumber ?? ""} · ${salary.ifsc ?? ""}`} />
          </>
        )}
      </div>
    </div>
  );
}

function SalaryForm({
  form,
  setForm,
  onSubmit,
  onCancel,
  busy,
  error,
}: {
  form: FormState;
  setForm: (f: FormState) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  busy: boolean;
  error: string;
}) {
  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value });

  const preview = salaryTotals({
    basic: num(form.basic),
    allowances: form.allowances.map((l) => ({ name: l.name, amount: num(l.amount) })),
    deductions: form.deductions.map((l) => ({ name: l.name, amount: num(l.amount) })),
  });

  const lineEditor = (key: "allowances" | "deductions", title: string) => {
    const lines = form[key];
    const update = (i: number, patch: Partial<LineDraft>) =>
      setForm({ ...form, [key]: lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
    return (
      <fieldset>
        <legend className="text-sm font-medium text-slate-700 mb-2">{title}</legend>
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input aria-label={`${title} name`} placeholder="Name" maxLength={50} value={l.name} onChange={(e) => update(i, { name: e.target.value })} className={inputClass} />
              <input aria-label={`${title} amount`} type="number" min={0} step="0.01" placeholder="Amount" value={l.amount} onChange={(e) => update(i, { amount: e.target.value })} className={`${inputClass} !w-36`} />
              <button type="button" aria-label="Remove" onClick={() => setForm({ ...form, [key]: lines.filter((_, j) => j !== i) })} className="px-2 text-slate-400 hover:text-red-700">✕</button>
            </div>
          ))}
          {lines.length < MAX_SALARY_LINES && (
            <button type="button" onClick={() => setForm({ ...form, [key]: [...lines, { name: "", amount: "" }] })} className="text-sm font-medium text-blue-800 hover:underline">
              + Add {key === "allowances" ? "allowance" : "deduction"}
            </button>
          )}
        </div>
      </fieldset>
    );
  };

  return (
    <form onSubmit={onSubmit} className="rounded-md border border-slate-200 bg-slate-50/50 p-5 space-y-5">
      <h3 className="font-semibold text-slate-900">New Salary</h3>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Field label="Effective from" htmlFor="sal-from" required>
          <input id="sal-from" type="date" value={form.effectiveFrom} onChange={set("effectiveFrom")} className={inputClass} required />
        </Field>
        <Field label="Basic salary (per month)" htmlFor="sal-basic" required>
          <input id="sal-basic" type="number" min={1} step="0.01" value={form.basic} onChange={set("basic")} className={inputClass} required />
        </Field>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {lineEditor("allowances", "Allowances")}
        {lineEditor("deductions", "Deductions")}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Field label="Payment mode" htmlFor="sal-mode" required>
          <select id="sal-mode" value={form.paymentMode} onChange={set("paymentMode")} className={inputClass}>
            {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Field>
        {form.paymentMode === "Bank Transfer" && (
          <>
            <Field label="Bank name" htmlFor="sal-bank" required>
              <input id="sal-bank" maxLength={100} value={form.bankName} onChange={set("bankName")} className={inputClass} required />
            </Field>
            <Field label="Account number" htmlFor="sal-acc" required>
              <input id="sal-acc" inputMode="numeric" autoComplete="off" maxLength={22} value={form.accountNumber} onChange={set("accountNumber")} className={inputClass} required />
            </Field>
            <Field label="IFSC" htmlFor="sal-ifsc" required>
              <input id="sal-ifsc" maxLength={11} value={form.ifsc} onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase() })} className={inputClass} required />
            </Field>
          </>
        )}
      </div>
      <p className="text-sm text-slate-600">
        Gross {formatMoney(preview.gross)} − Deductions {formatMoney(preview.totalDeductions)} ={" "}
        <span className="font-semibold text-slate-900">Net {formatMoney(preview.net)}</span> per month
      </p>
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={primaryButtonClass}>{busy ? "Saving..." : "Save Salary"}</button>
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>Cancel</button>
      </div>
    </form>
  );
}
