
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
  EmptyState,
} from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { DEFAULT_RULES, GENDERS, describeRules, type LeaveRules } from "@/lib/leave-policy";
import { useApiData } from "@/lib/use-api-data";
import { useCan } from "@/components/CurrentUserProvider";

type LeaveType = Partial<LeaveRules> & {
  _id: string;
  name: string;
  annualQuota: number;
  description?: string;
  isActive: boolean;
};

type NumberRules = Pick<
  LeaveRules,
  | "carryForwardMax"
  | "minServiceDays"
  | "maxOccasions"
  | "minNoticeDays"
  | "certificateAfterDays"
>;

type FormState = Omit<LeaveRules, "annualQuota" | keyof NumberRules> & {
  id: string;
  name: string;
  annualQuota: string;
  description: string;
} & { [K in keyof NumberRules]: string };

const EMPTY: FormState = {
  id: "",
  name: "",
  annualQuota: "",
  description: "",
  ...DEFAULT_RULES,
  carryForwardMax: "0",
  minServiceDays: "0",
  maxOccasions: "0",
  minNoticeDays: "0",
  certificateAfterDays: "0",
};

const toForm = (t: LeaveType): FormState => ({
  id: t._id,
  name: t.name,
  annualQuota: String(t.annualQuota),
  description: t.description ?? "",
  isPaid: t.isPaid !== false,
  proRata: Boolean(t.proRata),
  countCalendarDays: Boolean(t.countCalendarDays),
  eligibleGender: t.eligibleGender ?? "",
  excludedGender: t.excludedGender ?? "",
  occasionGroup: t.occasionGroup ?? "",
  lastResort: Boolean(t.lastResort),
  carryForwardMax: String(t.carryForwardMax ?? 0),
  minServiceDays: String(t.minServiceDays ?? 0),
  maxOccasions: String(t.maxOccasions ?? 0),
  minNoticeDays: String(t.minNoticeDays ?? 0),
  certificateAfterDays: String(t.certificateAfterDays ?? 0),
});

// HR configures leave types, their yearly days and the leave policy rules for each.
export default function LeaveTypesPage() {
  const canManage = useCan()("leave.type.manage");
  const { data, error: loadError, reload } =
    useApiData<{ leaveTypes: LeaveType[] }>("/api/leave-types");

  const [form, setForm] = useState<FormState>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const text =
    (key: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const check =
    (key: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.checked }));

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

    const num = (v: string) => (v === "" ? 0 : Number(v));

    const body = JSON.stringify({
      name: form.name,
      annualQuota: form.annualQuota === "" ? "" : Number(form.annualQuota),
      description: form.description,
      isPaid: form.isPaid,
      proRata: form.proRata,
      countCalendarDays: form.countCalendarDays,
      eligibleGender: form.eligibleGender,
      excludedGender: form.excludedGender,
      occasionGroup: form.occasionGroup,
      lastResort: form.lastResort,
      carryForwardMax: num(form.carryForwardMax),
      minServiceDays: num(form.minServiceDays),
      maxOccasions: num(form.maxOccasions),
      minNoticeDays: num(form.minNoticeDays),
      certificateAfterDays: num(form.certificateAfterDays),
    });

    run(async () => {
      const res = await apiFetch<{ message: string }>(
        form.id ? `/api/leave-types/${form.id}` : "/api/leave-types",
        {
          method: form.id ? "PUT" : "POST",
          body,
        }
      );

      setForm(EMPTY);
      return res;
    });
  }

  const toggle = (t: LeaveType) =>
    run(() =>
      apiFetch(`/api/leave-types/${t._id}`, {
        method: "PUT",
        body: JSON.stringify({ isActive: !t.isActive }),
      })
    );

  const numberField = (key: keyof NumberRules, label: string, hint: string) => (
    <Field label={label} htmlFor={`lt-${key}`}>
      <input
        id={`lt-${key}`}
        type="number"
        min={0}
        step={1}
        value={form[key]}
        onChange={text(key)}
        className={inputClass}
      />
      <span className="mt-1 block text-xs text-slate-500">{hint}</span>
    </Field>
  );

  const box = (
    key: "isPaid" | "proRata" | "countCalendarDays" | "lastResort",
    label: string
  ) => (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={form[key]}
        onChange={check(key)}
        className="h-4 w-4 rounded border-slate-300"
      />
      {label}
    </label>
  );

  return (
    <PageContainer>
      <PageHeader
        title="Leave Types"
        description="Configure leave types, the days each allows per year and the leave policy rules."
      />

      <div className="space-y-6">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(error || loadError) && (
          <Alert tone="error">{error || loadError}</Alert>
        )}

        {canManage && (
          <Card title={form.id ? `Edit Leave Type: ${form.name}` : "Add Leave Type"}>
            <form onSubmit={save} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-[1.5fr_1fr_2fr] gap-4">
                <Field label="Name" htmlFor="lt-name" required>
                  <input
                    id="lt-name"
                    maxLength={50}
                    placeholder="Earned Leave"
                    value={form.name}
                    onChange={text("name")}
                    className={inputClass}
                    required
                  />
                </Field>

                <Field label="Days per year" htmlFor="lt-quota" required>
                  <input
                    id="lt-quota"
                    type="number"
                    min={0}
                    max={365}
                    step={1}
                    value={form.annualQuota}
                    onChange={text("annualQuota")}
                    className={inputClass}
                    required
                  />
                </Field>

                <Field label="Description" htmlFor="lt-desc">
                  <input
                    id="lt-desc"
                    maxLength={300}
                    value={form.description}
                    onChange={text("description")}
                    className={inputClass}
                  />
                </Field>
              </div>

              <fieldset className="rounded-md border border-slate-200 p-4 space-y-4">
                <legend className="px-1 text-sm font-semibold text-slate-900">
                  Policy rules
                </legend>

                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {box("isPaid", "Paid leave")}
                  {box("proRata", "Pro-rata for new joiners")}
                  {box(
                    "countCalendarDays",
                    "Count all calendar days (weekends and holidays too)"
                  )}
                  {box(
                    "lastResort",
                    "Only when Earned Leave is used up (Loss of Pay)"
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Field label="Only for" htmlFor="lt-gender">
                    <select
                      id="lt-gender"
                      value={form.eligibleGender}
                      onChange={text("eligibleGender")}
                      className={inputClass}
                    >
                      <option value="">Everyone</option>
                      {GENDERS.map((g) => (
                        <option key={g} value={g}>
                          {g} employees
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Exclude" htmlFor="lt-excluded-gender">
                    <select
                      id="lt-excluded-gender"
                      value={form.excludedGender}
                      onChange={text("excludedGender")}
                      className={inputClass}
                    >
                      <option value="">Nobody</option>
                      {GENDERS.map((g) => (
                        <option key={g} value={g}>
                          {g} employees
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block text-xs text-slate-500">
                      Employees of this gender cannot apply for this leave type.
                    </span>
                  </Field>

                  {numberField(
                    "minServiceDays",
                    "Minimum service (days)",
                    "Days employed before it can start, e.g. 90 for Sick Leave"
                  )}

                  {numberField(
                    "carryForwardMax",
                    "Carry forward (max days)",
                    "Unused days that roll into next year"
                  )}

                  {numberField(
                    "maxOccasions",
                    "Times per career",
                    "0 = no limit, e.g. 2 for Maternity"
                  )}

                  <Field label="Shared limit group" htmlFor="lt-group">
                    <input
                      id="lt-group"
                      maxLength={50}
                      placeholder="e.g. Maternity"
                      value={form.occasionGroup}
                      onChange={text("occasionGroup")}
                      className={inputClass}
                    />
                    <span className="mt-1 block text-xs text-slate-500">
                      Types with the same group share the career limit
                    </span>
                  </Field>

                  {numberField(
                    "minNoticeDays",
                    "Notice (days)",
                    "A reminder when applying later, not a block"
                  )}

                  {numberField(
                    "certificateAfterDays",
                    "Certificate after (days)",
                    "Reminds employees to upload a certificate"
                  )}
                </div>
              </fieldset>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className={primaryButtonClass}
                >
                  {form.id ? "Save" : "Add"}
                </button>

                {form.id && (
                  <button
                    type="button"
                    onClick={() => setForm(EMPTY)}
                    className={secondaryButtonClass}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </Card>
        )}

        <Card title="All Leave Types">
          {!data?.leaveTypes.length ? (
            <EmptyState>No leave types yet.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-200">
              {data.leaveTypes.map((t) => (
                <li
                  key={t._id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-900">
                      {t.name} · {t.annualQuota}{" "}
                      {t.countCalendarDays ? "calendar" : "working"} days/year
                    </p>

                    {t.description && (
                      <p className="text-sm text-slate-500">{t.description}</p>
                    )}

                    {describeRules(t).length > 0 && (
                      <p className="mt-1 text-xs text-slate-600">
                        {describeRules(t).join(" · ")}
                      </p>
                    )}
                  </div>

                  <StatusBadge status={t.isActive ? "Active" : "Inactive"} />

                  {canManage && (
                    <div className="flex gap-3 text-sm font-medium">
                      <button
                        type="button"
                        onClick={() => {
                          setForm(toForm(t));
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="text-blue-800 hover:underline"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggle(t)}
                        className="text-slate-600 hover:underline"
                      >
                        {t.isActive ? "Deactivate" : "Activate"}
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
