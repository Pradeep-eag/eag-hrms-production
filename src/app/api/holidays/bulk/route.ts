import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { jsonError, readJson } from "@/lib/api";
import { MAX_HOLIDAY_ROWS, planHolidays, summarise, type HolidayRow } from "@/lib/holiday-sheet";
import Holiday from "@/models/Holiday";

// Holidays from a spreadsheet (HR, Manager, Team Manager, Super Admin: holiday.manage).
//   POST { rows, apply: false } → preview: what each row would do
//   POST { rows, apply: true }  → checks everything again, then saves
// Matched by date: new dates are added, a different name renames that day's
// holiday. Nothing is deleted. Leaves already applied for keep their day count.
export async function POST(request: Request) {
  const auth = await authorize(["holiday.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await readJson(request)) as { rows?: unknown; apply?: unknown } | null;
    if (!Array.isArray(body?.rows) || body.rows.length === 0) return jsonError("The file has no rows", 400);
    if (body.rows.length > MAX_HOLIDAY_ROWS) return jsonError(`At most ${MAX_HOLIDAY_ROWS} holidays per file`, 400);

    const rows: HolidayRow[] = body.rows.map((r: unknown, i: number) => {
      const o = (r ?? {}) as Record<string, unknown>;
      return {
        row: Number.isInteger(o.row) ? (o.row as number) : i + 2,
        date: typeof o.date === "string" ? o.date.trim() : "",
        name: typeof o.name === "string" ? o.name.trim() : "",
      };
    });

    await connectDB();
    const dates = rows.map((r) => r.date).filter(Boolean);
    const existing = new Map(
      (await Holiday.find({ date: { $in: dates } }).lean()).map((h) => [h.date, h.name] as [string, string])
    );
    const results = planHolidays(rows, existing);

    const apply = body.apply === true;
    const writes = results.filter((r) => r.status === "add" || r.status === "rename");
    if (apply && writes.length) {
      // Upsert by date: safe even if someone added the same day meanwhile
      await Holiday.bulkWrite(
        writes.map((r) => ({
          updateOne: { filter: { date: r.date }, update: { $set: { name: r.name } }, upsert: true },
        }))
      );
      for (const r of writes) r.status = r.status === "add" ? "added" : "renamed";
    }

    return NextResponse.json({ success: true, applied: apply, summary: summarise(results), results });
  } catch (error) {
    console.error("Bulk holidays error:", error);
    return jsonError("Failed to process the holidays", 500);
  }
}
