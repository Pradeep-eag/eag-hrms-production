
"use client";

import { useMemo, useState } from "react";
import { Alert, Card, EmptyState, formatDate, secondaryButtonClass } from "@/components/ui";
import { istDate } from "@/lib/attendance";
import { addDays, calendarDays, monthRange, weekRange, type CalendarDay } from "@/lib/leave-calendar";
import { useApiData } from "@/lib/use-api-data";

type Holiday = { date: string; name: string };
type HolidayResponse = { holidays: Holiday[] };
type View = "Week" | "Month";

const MONTH_FMT = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function monthLabel(date: string) {
  return MONTH_FMT.format(new Date(`${date}T00:00:00Z`));
}

function addMonths(date: string, amount: number) {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + amount, 1)).toISOString().slice(0, 10);
}

export default function PersonalHolidayCalendar() {
  const today = istDate();
  const [view, setView] = useState<View>("Month");
  const [anchor, setAnchor] = useState(today);

  const range = view === "Month" ? monthRange(anchor.slice(0, 7)) : weekRange(anchor);
  const year = Number(anchor.slice(0, 4));

  const company = useApiData<HolidayResponse>(`/api/holidays?year=${year}`);
  const personal = useApiData<HolidayResponse>(`/api/personal-holidays?year=${year}`);

  const companyByDate = useMemo(
    () => new Map((company.data?.holidays ?? []).map((holiday) => [holiday.date, holiday.name])),
    [company.data]
  );
  const personalByDate = useMemo(
    () => new Map((personal.data?.holidays ?? []).map((holiday) => [holiday.date, holiday.name])),
    [personal.data]
  );

  const days = useMemo(
    () => calendarDays(
      range.from,
      range.to,
      new Map(
        [...companyByDate.entries(), ...personalByDate.entries()].map(([date, name]) => [
          date,
          [
            companyByDate.has(date) ? `Company: ${companyByDate.get(date)}` : "",
            personalByDate.has(date) ? `Personal: ${personalByDate.get(date)}` : "",
          ].filter(Boolean).join(" · "),
        ])
      ),
      today
    ),
    [range.from, range.to, companyByDate, personalByDate, today]
  );

  const personalInRange = (personal.data?.holidays ?? []).filter(
    (holiday) => holiday.date >= range.from && holiday.date <= range.to
  );

  function move(step: number) {
    setAnchor(view === "Month" ? addMonths(anchor, step) : addDays(anchor, step * 7));
  }

  const loading = company.loading || personal.loading;

  return (
    <div className="space-y-4">
      {(company.error || personal.error) && (
        <Alert tone="error">{company.error || personal.error}</Alert>
      )}

      <Card title="My Holiday Calendar">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="inline-flex rounded-md border border-slate-300 p-0.5" role="group" aria-label="Calendar view">
            {(["Week", "Month"] as View[]).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => setView(option)}
                className={`rounded px-3 py-1 text-sm ${
                  view === option ? "bg-blue-800 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => move(-1)} className={`${secondaryButtonClass} !px-2 !py-1`} aria-label="Previous period">‹</button>
            <span className="min-w-36 text-center text-sm font-semibold text-slate-900">
              {view === "Month" ? monthLabel(range.from) : `${formatDate(range.from)} – ${formatDate(range.to)}`}
            </span>
            <button type="button" onClick={() => move(1)} className={`${secondaryButtonClass} !px-2 !py-1`} aria-label="Next period">›</button>
            <button type="button" onClick={() => setAnchor(today)} className="ml-1 text-sm font-medium text-blue-800 hover:underline">Today</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-2 px-4 pb-3 text-xs text-slate-600">
          <Legend className="bg-blue-200" label="Company holiday" />
          <Legend className="bg-violet-200" label="Personal holiday" />
          <Legend className="bg-slate-100 ring-1 ring-inset ring-slate-200" label="Weekend" />
          <Legend className="bg-blue-800" label="Today" />
        </div>

        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading calendar...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 min-w-28 border-b border-r border-slate-200 bg-slate-50 px-3 py-2 text-left">Day</th>
                  {days.map((day) => (
                    <th
                      key={day.date}
                      className={`min-w-16 border-b border-slate-200 px-1 py-2 text-center ${
                        day.today ? "bg-blue-800 text-white" : day.weekend ? "bg-slate-100 text-slate-500" : "bg-slate-50 text-slate-600"
                      }`}
                    >
                      <div>{day.weekday.slice(0, 3)}</div>
                      <div className="font-semibold">{day.day}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th className="sticky left-0 z-10 border-b border-r border-slate-200 bg-white px-3 py-3 text-left font-medium text-slate-700">Holiday</th>
                  {days.map((day) => {
                    const companyName = companyByDate.get(day.date);
                    const personalName = personalByDate.get(day.date);
                    return (
                      <td
                        key={day.date}
                        className={`h-16 border-b border-slate-100 p-1 text-center ${
                          day.weekend ? "bg-slate-50" : "bg-white"
                        }`}
                        title={[
                          companyName ? `Company: ${companyName}` : "",
                          personalName ? `Personal: ${personalName}` : "",
                        ].filter(Boolean).join("\n") || undefined}
                      >
                        <div className="flex flex-col items-center gap-1">
                          {companyName && <span className="max-w-20 rounded bg-blue-100 px-1 py-0.5 text-[10px] text-blue-900">{companyName}</span>}
                          {personalName && <span className="max-w-20 rounded bg-violet-100 px-1 py-0.5 text-[10px] text-violet-900">{personalName}</span>}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={`My Personal Holidays (${personalInRange.length})`}>
        {personalInRange.length === 0 ? (
          <EmptyState>No personal holidays uploaded for this period.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-200">
            {personalInRange.map((holiday) => (
              <li key={holiday.date} className="flex items-center gap-4 px-6 py-3">
                <span className="w-28 shrink-0 text-sm font-semibold text-violet-800">{formatDate(holiday.date)}</span>
                <span className="text-sm text-slate-900">{holiday.name}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded-sm ${className}`} />
      {label}
    </span>
  );
}
