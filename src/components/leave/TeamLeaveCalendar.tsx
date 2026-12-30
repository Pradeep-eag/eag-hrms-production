"use client";

import { useMemo, useState } from "react";
import {
  Alert,
  Card,
  dangerButtonClass,
  formatDate,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  EmptyState,
} from "@/components/ui";
import { istDate } from "@/lib/attendance";
import { apiFetch } from "@/lib/client-api";
import {
  addDays,
  calendarDays,
  leaveOn,
  monthRange,
  weekRange,
  type CalendarDay,
  type CalendarLeave,
} from "@/lib/leave-calendar";
import { useApiData } from "@/lib/use-api-data";

type Person = {
  _id: string;
  employeeId: string;
  name: string;
  designation: string;
  department: string;
  location: string;
};

type CalendarData = {
  today: string;
  employees: Person[];
  truncated: boolean;
  leaves: CalendarLeave[];
  holidays: { date: string; name: string }[];
  summary: {
    onLeaveToday: number;
    upcoming: number;
    pending: number;
  };
  filters: {
    departments: { _id: string; name: string }[];
    locations: string[];
  };
};

type View = "Month" | "Week";

const CHIP = {
  Approved: "bg-emerald-600 text-white",
  Pending: "bg-amber-300 text-amber-950 ring-1 ring-inset ring-amber-500",
};

const MONTH_FMT = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const monthLabel = (date: string) =>
  MONTH_FMT.format(new Date(`${date}T00:00:00Z`));

export default function TeamLeaveCalendar({
  focus,
}: {
  focus?: { date: string; leaveId: string } | null;
}) {

  const [view, setView] = useState<View>("Month");
  const [anchor, setAnchor] = useState(focus?.date ?? istDate());
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState(focus?.leaveId ?? "");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const range =
    view === "Month"
      ? monthRange(anchor.slice(0, 7))
      : weekRange(anchor);

  const params = new URLSearchParams({
    from: range.from,
    to: range.to,
  });

  if (department) params.set("department", department);
  if (location) params.set("location", location);
  if (q.trim()) params.set("q", q.trim());

  const {
    data,
    error: loadError,
    loading,
    reload,
  } = useApiData<CalendarData>(`/api/leaves/calendar?${params}`);

  const days = useMemo(
    () =>
      data
        ? calendarDays(
            range.from,
            range.to,
            new Map(data.holidays.map((h) => [h.date, h.name])),
            data.today
          )
        : [],
    [data, range.from, range.to]
  );

  const byPerson = useMemo(() => {
    const map = new Map<string, CalendarLeave[]>();

    for (const l of data?.leaves ?? []) {
      map.set(l.employee, [
        ...(map.get(l.employee) ?? []),
        l,
      ]);
    }

    return map;
  }, [data]);

  const people = useMemo(
    () => new Map((data?.employees ?? []).map((p) => [p._id, p])),
    [data]
  );

  const selected =
    data?.leaves.find((l) => l._id === selectedId) ?? null;

  const overlapping = selected
    ? (data?.leaves ?? []).filter(
        (l) =>
          l._id !== selected._id &&
          l.startDate <= selected.endDate &&
          l.endDate >= selected.startDate
      )
    : [];

  // The server decides: the reporting manager first, then HR / Super Admin
  const canDecide = selected?.status === "Pending" && Boolean(selected.canDecide);

  function move(step: number) {
    setAnchor(
      view === "Month"
        ? addMonths(anchor, step)
        : addDays(anchor, 7 * step)
    );
  }

  async function decide(action: "approve" | "reject") {
    if (!selected) return;

    setError("");
    setNotice("");

    if (action === "reject" && !remarks.trim()) {
      setError("Please write the reason for rejecting this leave");
      return;
    }

    try {
      setBusy(true);

      const res = await apiFetch<{ message: string }>(
        `/api/leaves/${selected._id}/${action}`,
        {
          method: "PUT",
          body: JSON.stringify({ remarks }),
        }
      );

      setNotice(res.message);
      setRemarks("");

      if (action === "reject") setSelectedId("");

      reload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update the request"
      );
    } finally {
      setBusy(false);
    }
  }

  const compact = view === "Month";
  const cellW = compact ? "w-7 min-w-7" : "w-20 min-w-20";

  const offCount = (day: CalendarDay) =>
    (data?.employees ?? []).filter((p) =>
      leaveOn(byPerson.get(p._id) ?? [], day)
    ).length;

  // Shared vertical divider styling for all date columns
  const dateDivider = "border-r border-slate-200";

  return (
    <div className="space-y-4">
      <Card>
        <div className="p-4 flex flex-wrap items-center gap-3">
          <div
            className="inline-flex rounded-md border border-slate-300 p-0.5"
            role="group"
            aria-label="View"
          >
            {(["Week", "Month"] as View[]).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`px-3 py-1 text-sm rounded ${
                  view === v
                    ? "bg-blue-800 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => move(-1)}
              className={`${secondaryButtonClass} !px-2 !py-1`}
              aria-label="Previous"
            >
              ‹
            </button>

            <span className="min-w-36 text-center text-sm font-semibold text-slate-900">
              {view === "Month"
                ? monthLabel(range.from)
                : `${formatDate(range.from)} – ${formatDate(range.to)}`}
            </span>

            <button
              type="button"
              onClick={() => move(1)}
              className={`${secondaryButtonClass} !px-2 !py-1`}
              aria-label="Next"
            >
              ›
            </button>

            <button
              type="button"
              onClick={() => setAnchor(istDate())}
              className="ml-1 text-sm font-medium text-blue-800 hover:underline"
            >
              Today
            </button>
          </div>

          <div className="flex flex-1 flex-wrap justify-end gap-2">
            <select
              aria-label="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className={`${inputClass} !w-auto !py-1 text-sm`}
            >
              <option value="">All departments</option>
              {data?.filters.departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={`${inputClass} !w-auto !py-1 text-sm`}
            >
              <option value="">All locations</option>
              {data?.filters.locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>

            <input
              aria-label="Search person"
              placeholder="Search name or ID"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={`${inputClass} !w-44 !py-1 text-sm`}
            />
          </div>
        </div>

        <div className="px-4 pb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
          <Legend className={CHIP.Approved} label="Approved" />
          <Legend className={CHIP.Pending} label="Pending approval" />
          <Legend className="bg-slate-300" label="Holiday" />
          <Legend
            className="bg-slate-100 ring-1 ring-inset ring-slate-200"
            label="Weekend"
          />

          {data && (
            <span className="ml-auto flex flex-wrap gap-x-4 gap-y-1 font-medium">
              <span className="text-emerald-700">
                On leave today: {data.summary.onLeaveToday}
              </span>
              <span className="text-slate-700">
                Starting in 7 days: {data.summary.upcoming}
              </span>
              <span className="text-amber-700">
                Pending requests: {data.summary.pending}
              </span>
            </span>
          )}
        </div>
      </Card>

      {notice && <Alert tone="success">{notice}</Alert>}

      {(error || loadError) && (
        <Alert tone="error">{error || loadError}</Alert>
      )}

      {selected && (
        <Card>
          <div className="p-4 space-y-3 text-sm">
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-900">
                  {people.get(selected.employee)?.name ?? "Employee"} ·{" "}
                  {selected.type}
                </p>

                <p className="text-slate-700">
                  {formatDate(selected.startDate)} –{" "}
                  {formatDate(selected.endDate)} · {selected.days} day(s) ·{" "}
                  <span
                    className={
                      selected.status === "Pending"
                        ? "text-amber-700 font-medium"
                        : "text-emerald-700 font-medium"
                    }
                  >
                    {selected.awaiting ?? selected.status}
                  </span>
                </p>

                <p className="text-slate-500">
                  Reason: {selected.reason}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedId("")}
                className="text-sm text-slate-500 hover:text-slate-800"
                aria-label="Close details"
              >
                ✕
              </button>
            </div>

            <p
              className={
                overlapping.length
                  ? "text-red-700"
                  : "text-emerald-700"
              }
            >
              {overlapping.length
                ? `Also off during these dates: ${overlapping
                    .map(
                      (l) =>
                        `${people.get(l.employee)?.name ?? "Someone"} (${l.code}, ${formatDate(l.startDate)}${l.endDate !== l.startDate ? ` – ${formatDate(l.endDate)}` : ""}, ${l.status.toLowerCase()})`
                    )
                    .join("; ")}`
                : "Nobody else shown here is off during these dates."}
            </p>

            {canDecide && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  aria-label="Remarks"
                  placeholder="Remarks (required to reject)"
                  maxLength={500}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className={`${inputClass} flex-1`}
                />

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide("approve")}
                  className={primaryButtonClass}
                >
                  Approve
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide("reject")}
                  className={dangerButtonClass}
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </Card>
      )}

      <Card>
        {!data ? (
          <p className="p-6 text-sm text-slate-500">
            {loading ? "Loading calendar..." : "No data"}
          </p>
        ) : data.employees.length === 0 ? (
          <EmptyState>No one matches these filters.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-20 bg-slate-50 border-b border-r border-slate-200 px-3 py-1 text-left font-semibold text-slate-600 min-w-44 w-44">
                    Team member ({data.employees.length})
                  </th>

                  {days.map((d) => (
                    <th
                      key={d.date}
                      title={d.holiday || undefined}
                      className={`${cellW} ${dateDivider} border-b border-slate-200 py-1 text-center font-medium ${dayTone(d)} ${
                        d.today ? "!bg-blue-800 !text-white" : ""
                      }`}
                    >
                      <div className="text-[10px] leading-3">
                        {compact ? d.weekday[0] : d.weekday}
                      </div>
                      <div className="leading-4">{d.day}</div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {data.employees.map((p) => {
                  const leaves = byPerson.get(p._id) ?? [];

                  return (
                    <tr key={p._id} className="group">
                      <td className="sticky left-0 z-10 bg-white group-hover:bg-blue-50 border-b border-r border-slate-200 px-3 py-0.5 min-w-44 w-44 max-w-44">
                        <div
                          className="truncate font-medium text-slate-900 leading-4"
                          title={`${p.name} (${p.employeeId})`}
                        >
                          {p.name}
                        </div>
                        <div className="truncate text-[10px] text-slate-500 leading-3">
                          {p.designation || p.employeeId}
                        </div>
                      </td>

                      {days.map((d) => {
                        const l = leaveOn(leaves, d);

                        return (
                          <td
                            key={d.date}
                            title={d.holiday || undefined}
                            className={`${cellW} h-7 ${dateDivider} border-b border-slate-200 p-0.5 text-center ${dayTone(d)} group-hover:brightness-95`}
                          >
                            {l && (
                              <button
                                type="button"
                                onClick={() => setSelectedId(l._id)}
                                title={`${p.name}: ${l.type} (${l.status}) ${formatDate(l.startDate)} – ${formatDate(l.endDate)}`}
                                className={`w-full h-5 rounded text-[9px] font-bold leading-5 ${
                                  CHIP[l.status]
                                } ${
                                  selectedId === l._id
                                    ? "outline-2 outline-offset-1 outline-blue-800"
                                    : ""
                                }`}
                              >
                                {compact
                                  ? l.code
                                  : `${l.code} · ${
                                      l.status === "Pending"
                                        ? "Pending"
                                        : "Off"
                                    }`}
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>

              <tfoot>
                <tr>
                  <td className="sticky left-0 z-10 bg-slate-50 border-r border-slate-200 px-3 py-1 font-semibold text-slate-600">
                    Off that day
                  </td>

                  {days.map((d) => {
                    const n = offCount(d);

                    return (
                      <td
                        key={d.date}
                        className={`${cellW} ${dateDivider} border-t border-slate-200 py-1 text-center font-semibold ${
                          n >= 2
                            ? "bg-red-50 text-red-700"
                            : n === 1
                              ? "text-slate-700"
                              : "text-slate-300"
                        }`}
                      >
                        {n || "·"}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {data?.truncated && (
          <p className="px-4 py-2 text-xs text-slate-500">
            Showing the first 500 people. Use the filters to narrow the list.
          </p>
        )}
      </Card>
    </div>
  );
}

function Legend({
  className,
  label,
}: {
  className: string;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-block h-3 w-3 rounded-sm ${className}`}
      />
      {label}
    </span>
  );
}

function dayTone(d: CalendarDay) {
  if (d.holiday) return "bg-slate-300 text-slate-700";
  if (d.weekend) return "bg-slate-100 text-slate-500";
  return "bg-white text-slate-700";
}

function addMonths(date: string, n: number) {
  const [y, m] = date.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}