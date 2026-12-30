// Team leave calendar: who is off on which day. Shared by the API and the UI
// (no database code here). Dates are "YYYY-MM-DD" strings, like leave.
import { datesBetween, isWeekend } from "@/lib/leave";

export type CalendarLeave = {
  _id: string;
  employee: string;
  type: string;
  code: string;
  status: "Approved" | "Pending";
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  countCalendarDays: boolean; // e.g. maternity: weekends and holidays are leave too
  // Only on the calendar API: where a Pending request waits, and whether the
  // signed-in user may approve or reject it right now
  awaiting?: string | null;
  canDecide?: boolean;
};

export type CalendarDay = {
  date: string;
  weekday: string; // "Mon"
  day: number; // 16
  weekend: boolean;
  holiday: string; // holiday name, or ""
  today: boolean;
};

export const MAX_CALENDAR_DAYS = 42;

// Short label for a leave type: "Sick Leave" → SL, "Loss of Pay" → LOP,
// "Maternity Leave (Adoption)" → MLA. At most 3 letters.
export function leaveCode(name: string): string {
  const words = name.replace(/[()]/g, " ").split(/\s+/).filter(Boolean);
  const code = words.map((w) => w[0].toUpperCase()).join("");
  return code.slice(0, 3) || "L";
}

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (date: string) => new Date(`${date}T00:00:00Z`);

export function addDays(date: string, n: number) {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

// "2026-11" → 1st to last day of that month
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` };
}

// The Monday-to-Sunday week that contains `date`
export function weekRange(date: string) {
  const dow = (utc(date).getUTCDay() + 6) % 7; // Monday = 0
  const from = addDays(date, -dow);
  return { from, to: addDays(from, 6) };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function calendarDays(from: string, to: string, holidays: ReadonlyMap<string, string>, today: string): CalendarDay[] {
  return datesBetween(from, to).map((date) => ({
    date,
    weekday: WEEKDAYS[utc(date).getUTCDay()],
    day: utc(date).getUTCDate(),
    weekend: isWeekend(date),
    holiday: holidays.get(date) ?? "",
    today: date === today,
  }));
}

// The leave someone is on that day, if any. Weekends and holidays inside a
// leave are not leave days, except for calendar-day leave such as maternity.
export function leaveOn(leaves: readonly CalendarLeave[], day: CalendarDay): CalendarLeave | null {
  for (const l of leaves) {
    if (day.date < l.startDate || day.date > l.endDate) continue;
    if (!l.countCalendarDays && (day.weekend || day.holiday)) continue;
    return l;
  }
  return null;
}

// Numbers for the summary boxes, over the leaves given (already in scope)
export function calendarSummary(leaves: readonly CalendarLeave[], today: string) {
  const weekEnd = addDays(today, 7);
  const onLeaveToday = new Set(
    leaves.filter((l) => l.status === "Approved" && l.startDate <= today && l.endDate >= today).map((l) => l.employee)
  ).size;
  const upcoming = leaves.filter((l) => l.startDate > today && l.startDate <= weekEnd).length;
  const pending = leaves.filter((l) => l.status === "Pending").length;
  return { onLeaveToday, upcoming, pending };
}