// Attendance helpers shared by the API and the UI (no database code here).
//
// shortcut: the whole company is assumed to be in India (IST, UTC+5:30, no DST);
// store a time zone per employee/location if offices open elsewhere.
export const TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET = "+05:30";

export const ATTENDANCE_STATUSES = ["Present", "Absent", "Leave"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const CORRECTION_STATUSES = ["Pending", "Approved", "Rejected"] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];

// Calendar date ("YYYY-MM-DD") of a moment, in IST
export function istDate(moment: Date = new Date()) {
  // en-CA formats dates as YYYY-MM-DD
  return moment.toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
}

export function isDateString(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isTimeString(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// "2026-11-05" + "09:30" (IST) → Date
export function istDateTime(date: string, time: string) {
  return new Date(`${date}T${time}:00${IST_OFFSET}`);
}

// Date → "09:30" in IST, for filling time inputs
export function istTime(moment: Date | string) {
  return new Date(moment).toLocaleTimeString("en-GB", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

// Date → "09:30 AM" in IST, for display
export function formatTime(moment?: Date | string | null) {
  if (!moment) return "—";
  return new Date(moment).toLocaleTimeString("en-IN", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

// "8h 45m", or "—" when the day is not complete
export function formatDuration(checkIn?: Date | string | null, checkOut?: Date | string | null) {
  if (!checkIn || !checkOut) return "—";
  const minutes = Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 60000);
  if (minutes < 0) return "—";
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

// First and last date of a "YYYY-MM" month
export function monthRange(month: string): { from: string; to: string } | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [y, m] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}` };
}

// Validates times typed for a day. Returns an error message or null.
export function checkTimes(date: string, checkIn?: string, checkOut?: string): string | null {
  if (checkIn !== undefined && !isTimeString(checkIn)) return "Enter check-in time as HH:MM";
  if (checkOut !== undefined && !isTimeString(checkOut)) return "Enter check-out time as HH:MM";
  if (checkOut && !checkIn) return "A check-out time needs a check-in time";
  if (checkIn && checkOut && checkOut <= checkIn) return "Check-out must be after check-in";
  if (date > istDate()) return "Date cannot be in the future";
  return null;
}
