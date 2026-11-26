// The holiday spreadsheet (bulk upload), shared by the browser and the server.
// No database code and no Excel library here.

import { toIsoDate } from "@/lib/employee-sheet";
import { validateHoliday } from "@/lib/leave";

export const HOLIDAY_HEADERS = ["Date", "Holiday Name"] as const;
export const MAX_HOLIDAY_ROWS = 200;

// date is "YYYY-MM-DD" when it could be read, otherwise the cell as typed
export type HolidayRow = { row: number; date: string; name: string };

export type HolidayStatus = "add" | "rename" | "unchanged" | "error" | "added" | "renamed";
export type HolidayResult = {
  row: number;
  date: string;
  name: string;
  status: HolidayStatus;
  from: string; // the current name, for a rename
  message: string;
};

// "Date", "date " and "DATE" all match; "Name", "Holiday", "Occasion"... are the name
const normalise = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "");
const DATE_HEADERS = new Set(["date", "holidaydate"]);
const NAME_HEADERS = new Set(["holidayname", "name", "holiday", "occasion", "festival", "description"]);

// One spreadsheet row ({ header: cell }) → { date, name }, or null for a blank row
export function holidayRowFromSheet(raw: Record<string, unknown>, row: number): HolidayRow | null {
  let date = "";
  let name = "";
  for (const [header, cell] of Object.entries(raw)) {
    const key = normalise(header);
    if (cell === null || cell === undefined || String(cell).trim() === "") continue;
    if (DATE_HEADERS.has(key)) date = toIsoDate(cell) ?? String(cell).trim();
    else if (NAME_HEADERS.has(key)) name = String(cell).trim();
  }
  return date || name ? { row, date, name } : null;
}

// What uploading these rows would do. Holidays are matched by date: a new date
// is added, a known date with a different name is renamed. Nothing is deleted.
export function planHolidays(rows: HolidayRow[], existing: Map<string, string>): HolidayResult[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const base = { row: r.row, date: r.date, name: r.name, from: "", message: "" };
    const { data, error } = validateHoliday({ date: r.date, name: r.name });
    if (error || !data) {
      const message = !r.date ? "Date is missing" : error === "Enter a valid date" ? `"${r.date}" is not a valid date` : error ?? "Invalid row";
      return { ...base, status: "error", message };
    }
    const earlier = seen.get(data.date);
    if (earlier) return { ...base, status: "error", message: `Same date as row ${earlier}; one holiday per date` };
    seen.set(data.date, r.row);

    const current = existing.get(data.date);
    if (current === undefined) return { ...base, date: data.date, name: data.name, status: "add" };
    if (current === data.name) return { ...base, date: data.date, name: data.name, status: "unchanged" };
    return { ...base, date: data.date, name: data.name, status: "rename", from: current };
  });
}

export function summarise(results: HolidayResult[]) {
  const count = (...s: HolidayStatus[]) => results.filter((r) => s.includes(r.status)).length;
  return {
    rows: results.length,
    add: count("add", "added"),
    rename: count("rename", "renamed"),
    unchanged: count("unchanged"),
    errors: count("error"),
  };
}
