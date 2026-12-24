"use client";

import { useState } from "react";
import { useCan } from "@/components/CurrentUserProvider";
import HolidayUpload from "@/components/HolidayUpload";
import PersonalHolidayUpload from "@/components/PersonalHolidayUpload";
import PersonalHolidayCalendar from "@/components/leave/PersonalHolidayCalendar";
import EmployeesPersonalHolidays from "@/components/leave/EmployeesPersonalHolidays";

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
  EmptyState,
} from "@/components/ui";

import { istDate } from "@/lib/attendance";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";

type Holiday = {
  _id: string;
  date: string;
  name: string;
};

export default function HolidaysPage() {
  const can = useCan();

  const canManage = can("holiday.manage");

  // Employees, Managers and Team Managers can manage their own holidays.
  // HR and Super Admin use the employee holiday directory instead.
  const canUploadPersonal =
    can("holiday.personal.upload.self") &&
    !can("employee.read.all");

  const canViewEmployeeHolidays = can("employee.read.all");

  const today = istDate();

  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [personalVersion, setPersonalVersion] = useState(0);

  const {
    data,
    error: loadError,
    reload,
  } = useApiData<{ holidays: Holiday[] }>(
    `/api/holidays?year=${year}`
  );

  const [form, setForm] = useState({
    id: "",
    date: "",
    name: "",
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(action: () => Promise<{ message: string }>) {
    setError("");
    setNotice("");

    try {
      setBusy(true);

      const result = await action();

      setNotice(result.message);
      reload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setBusy(false);
    }
  }

  function save(event: React.FormEvent) {
    event.preventDefault();

    const body = JSON.stringify({
      date: form.date,
      name: form.name,
    });

    run(async () => {
      const result = await apiFetch<{ message: string }>(
        form.id
          ? `/api/holidays/${form.id}`
          : "/api/holidays",
        {
          method: form.id ? "PUT" : "POST",
          body,
        }
      );

      setForm({
        id: "",
        date: "",
        name: "",
      });

      return result;
    });
  }

  function remove(holiday: Holiday) {
    if (
      !window.confirm(
        `Delete the holiday "${holiday.name}" on ${formatDate(holiday.date)}?`
      )
    ) {
      return;
    }

    run(() =>
      apiFetch(`/api/holidays/${holiday._id}`, {
        method: "DELETE",
      })
    );
  }

  const holidays = data?.holidays ?? [];

  return (
    <PageContainer wide>
      <PageHeader
  title="Holiday Calendar"
  description="Company holidays. These days are not counted as leave."
/>

      <div className="space-y-6">
        {notice && (
          <Alert tone="success">
            {notice}
          </Alert>
        )}

        {(error || loadError) && (
          <Alert tone="error">
            {error || loadError}
          </Alert>
        )}

        {/* Personal holiday upload and calendar: Employees and Managers */}
        {canUploadPersonal && (
          <>
            <PersonalHolidayUpload
              onSaved={() => {
                setPersonalVersion((value) => value + 1);
              }}
            />

            <PersonalHolidayCalendar
              key={personalVersion}
            />
          </>
        )}

        {/* All employees' personal holidays: HR and Super Admin */}
        {canViewEmployeeHolidays && (
          <EmployeesPersonalHolidays />
        )}

        {/* Existing company holiday management */}
        {canManage && (
          <Card
            title={form.id ? "Edit Holiday" : "Add Holiday"}
          >
            <form
              onSubmit={save}
              className="grid grid-cols-1 items-end gap-4 p-6 md:grid-cols-[1fr_2fr_auto]"
            >
              <Field
                label="Date"
                htmlFor="hd-date"
                required
              >
                <input
                  id="hd-date"
                  type="date"
                  value={form.date}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      date: event.target.value,
                    })
                  }
                  className={inputClass}
                  required
                />
              </Field>

              <Field
                label="Name"
                htmlFor="hd-name"
                required
              >
                <input
                  id="hd-name"
                  maxLength={100}
                  value={form.name}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      name: event.target.value,
                    })
                  }
                  className={inputClass}
                  required
                />
              </Field>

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
                    onClick={() =>
                      setForm({
                        id: "",
                        date: "",
                        name: "",
                      })
                    }
                    className={secondaryButtonClass}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </Card>
        )}

        {/* Existing company Excel upload */}
        {canManage && (
          <HolidayUpload
            year={year}
            holidays={holidays}
            onSaved={reload}
          />
        )}

        {/* Existing company holiday list */}
        <Card title={`Holidays in ${year}`}>
          {holidays.length === 0 ? (
            <EmptyState>
              No holidays added for {year}.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-slate-200">
              {holidays.map((holiday) => (
                <li
                  key={holiday._id}
                  className={`flex items-center gap-4 px-6 py-4 ${
                    holiday.date < today ? "opacity-60" : ""
                  }`}
                >
                  <div className="w-28 shrink-0 text-sm font-semibold text-blue-800">
                    {formatDate(holiday.date)}
                  </div>

                  <div className="flex-1 text-slate-900">
                    {holiday.name}
                  </div>

                  {canManage && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            id: holiday._id,
                            date: holiday.date,
                            name: holiday.name,
                          })
                        }
                        className="text-sm font-medium text-blue-800 hover:underline"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => remove(holiday)}
                        className={`${dangerButtonClass} !px-3 !py-1`}
                      >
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