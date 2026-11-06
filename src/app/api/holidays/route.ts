import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, jsonError, readJson } from "@/lib/api";
import { validateHoliday } from "@/lib/leave";
import Holiday from "@/models/Holiday";

// GET /api/holidays?year=2026  (everyone can view the calendar)
export async function GET(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;

  try {
    const year = new URL(request.url).searchParams.get("year");
    if (year && !/^\d{4}$/.test(year)) return jsonError("Invalid year", 400);

    await connectDB();
    const holidays = await Holiday.find(year ? { date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } } : {})
      .sort({ date: 1 })
      .lean();
    return NextResponse.json({ success: true, holidays });
  } catch (error) {
    console.error("Get holidays error:", error);
    return jsonError("Failed to fetch holidays", 500);
  }
}

// POST /api/holidays  { date, name }
export async function POST(request: Request) {
  const auth = await authorize(["holiday.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { data, error } = validateHoliday(await readJson(request));
    if (error || !data) return jsonError(error ?? "Invalid input", 400);

    await connectDB();
    const holiday = await Holiday.create(data);
    return NextResponse.json({ success: true, message: "Holiday added", holiday }, { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) return jsonError("There is already a holiday on this date", 409);
    console.error("Create holiday error:", error);
    return jsonError("Failed to add holiday", 500);
  }
}
