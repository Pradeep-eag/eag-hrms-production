"use client";

import { useState } from "react";
import { Alert, DetailItem, Field, formatDate, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { ACCOUNT_TYPES, type BankStatus } from "@/lib/bank";
import { useApiData } from "@/lib/use-api-data";

type Bank = {
  accountHolderName: string;
  bankName: string;
  accountNumber: string; // masked unless the viewer is HR
  ifsc: string;
  branch?: string;
  accountType: string;
  status: BankStatus;
  updatedAt: string;
  updatedBy?: { name: string } | null;
  verifiedBy?: { name: string } | null;
  verifiedAt?: string;
  history: { bankName: string; ifsc: string; accountLast4: string; changedBy?: { name: string } | null; changedAt: string }[];
};

const EMPTY = { accountHolderName: "", bankName: "", accountNumber: "", confirmAccountNumber: "", ifsc: "", branch: "", accountType: "Savings" };

// Bank Details tab of the employee profile (HR, or the employee themselves)
export default function BankPanel({ employeeId, isOwn, exited }: { employeeId: string; isOwn: boolean; exited: boolean }) {
  const { data, error: loadError, loading, reload } = useApiData<{ bank: Bank | null; canVerify: boolean }>(`/api/employees/${employeeId}/bank`);
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => (f ? { ...f, [key]: key === "ifsc" ? e.target.value.toUpperCase() : e.target.value } : f));

  if (loading && !data) return <p className="text-sm text-slate-500">Loading bank details...</p>;
  if (!data) return <Alert tone="error">{loadError || "Could not load bank details"}</Alert>;
  const bank = data.bank;

  function edit() {
    setNotice("");
    setError("");
    // The account number is always typed again (it is masked for employees)
    setForm(bank ? { ...EMPTY, accountHolderName: bank.accountHolderName, bankName: bank.bankName, ifsc: bank.ifsc, branch: bank.branch ?? "", accountType: bank.accountType } : EMPTY);
  }

  async function act(request: () => Promise<{ message: string }>) {
    setError("");
    setNotice("");
    try {
      setBusy(true);
      setNotice((await request()).message);
      setForm(null);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    act(() => apiFetch(`/api/employees/${employeeId}/bank`, { method: "PUT", body: JSON.stringify(form) }));
  };
  const verify = () => act(() => apiFetch(`/api/employees/${employeeId}/bank/verify`, { method: "POST" }));

  return (
    <div className="space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && !form && <Alert tone="error">{error}</Alert>}

      {!form && (
        bank ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
                  bank.status === "Verified" ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-amber-50 text-amber-800 ring-amber-600/25"
                }`}
              >
                {bank.status === "Verified" ? "Verified" : "Pending HR verification"}
              </span>
              <span className="text-xs text-slate-500">
                Updated {formatDate(bank.updatedAt)}{bank.updatedBy?.name ? ` by ${bank.updatedBy.name}` : ""}
                {bank.status === "Verified" && bank.verifiedBy?.name ? ` · verified by ${bank.verifiedBy.name}` : ""}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <DetailItem label="Account Holder Name" value={bank.accountHolderName} />
              <DetailItem label="Bank Name" value={bank.bankName} />
              <DetailItem label="Account Number" value={<span className="font-mono tracking-wide">{bank.accountNumber}</span>} />
              <DetailItem label="IFSC" value={<span className="font-mono">{bank.ifsc}</span>} />
              <DetailItem label="Branch" value={bank.branch} />
              <DetailItem label="Account Type" value={bank.accountType} />
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-500">
            {isOwn ? "You have not added your bank details yet. Your salary is paid into this account." : "No bank details have been added yet."}
          </p>
        )
      )}

      {!form && !exited && (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={edit} className={bank ? secondaryButtonClass : primaryButtonClass}>
            {bank ? "Update Bank Details" : "Add Bank Details"}
          </button>
          {data.canVerify && (
            <button type="button" disabled={busy} onClick={verify} className={primaryButtonClass}>
              {busy ? "Verifying..." : "Mark as Verified"}
            </button>
          )}
        </div>
      )}

      {form && (
        <form onSubmit={save} className="rounded-md border border-slate-200 bg-slate-50/50 p-5 space-y-4">
          <h3 className="font-semibold text-slate-900">{bank ? "Update Bank Details" : "Add Bank Details"}</h3>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Account holder name (as in the bank)" htmlFor="bk-holder" required>
              <input id="bk-holder" maxLength={100} value={form.accountHolderName} onChange={set("accountHolderName")} className={inputClass} required />
            </Field>
            <Field label="Bank name" htmlFor="bk-bank" required>
              <input id="bk-bank" maxLength={100} placeholder="e.g. HDFC Bank" value={form.bankName} onChange={set("bankName")} className={inputClass} required />
            </Field>
            <Field label="Account number" htmlFor="bk-acc" required>
              <input id="bk-acc" inputMode="numeric" autoComplete="off" maxLength={22} value={form.accountNumber} onChange={set("accountNumber")} className={inputClass} required />
            </Field>
            <Field label="Confirm account number" htmlFor="bk-acc2" required>
              <input
                id="bk-acc2"
                inputMode="numeric"
                autoComplete="off"
                maxLength={22}
                value={form.confirmAccountNumber}
                onChange={set("confirmAccountNumber")}
                onPaste={(e) => e.preventDefault()}
                className={inputClass}
                required
              />
            </Field>
            <Field label="IFSC" htmlFor="bk-ifsc" required>
              <input id="bk-ifsc" maxLength={11} placeholder="e.g. HDFC0001234" value={form.ifsc} onChange={set("ifsc")} className={`${inputClass} font-mono`} required />
            </Field>
            <Field label="Branch" htmlFor="bk-branch">
              <input id="bk-branch" maxLength={100} value={form.branch} onChange={set("branch")} className={inputClass} />
            </Field>
            <Field label="Account type" htmlFor="bk-type" required>
              <select id="bk-type" value={form.accountType} onChange={set("accountType")} className={inputClass}>
                {ACCOUNT_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
          </div>
          <p className="text-xs text-slate-500">
            {isOwn
              ? "Type the account number twice. HR verifies changes before your salary is paid into the new account."
              : "Details saved by HR are marked as verified."}{" "}
            The IFSC is on your cheque book or passbook.
          </p>
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className={primaryButtonClass}>{busy ? "Saving..." : "Save"}</button>
            <button type="button" onClick={() => { setForm(null); setError(""); }} className={secondaryButtonClass}>Cancel</button>
          </div>
        </form>
      )}

      {bank && bank.history.length > 0 && !form && (
        <div>
          <h3 className="text-sm font-semibold text-slate-900 mb-2">Previous Accounts</h3>
          <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-sm">
            {[...bank.history].reverse().map((h, i) => (
              <li key={i} className="px-4 py-2 flex flex-wrap justify-between gap-2 text-slate-700">
                <span>{h.bankName} · ending {h.accountLast4} · {h.ifsc}</span>
                <span className="text-slate-500">Replaced {formatDate(h.changedAt)}{h.changedBy?.name ? ` by ${h.changedBy.name}` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
