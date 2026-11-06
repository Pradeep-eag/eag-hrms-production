import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { validateHoliday } from "@/lib/leave";
import Holiday from "@/models/Holiday";

type RouteContext = { params: Promise<{ id: string }> };

// PUT /api/holidays/:id  { date, name }
// Leaves already applied for keep the day count they were given.
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["holiday.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Holiday not found", 404);

    const { data, error } = validateHoliday(await readJson(request));
    if (error || !data) return jsonError(error ?? "Invalid input", 400);

    await connectDB();
    const holiday = await Holiday.findByIdAndUpdate(id, { $set: data }, { returnDocument: "after" }).lean();
    if (!holiday) return jsonError("Holiday not found", 404);

    return NextResponse.json({ success: true, message: "Holiday updated", holiday });
  } catch (error) {
    if (isDuplicateKeyError(error)) return jsonError("There is already a holiday on this date", 409);
    console.error("Update holiday error:", error);
    return jsonError("Failed to update holiday", 500);
  }
}

// DELETE /api/holidays/:id  (spec 10: HR can delete holidays)
export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await authorize(["holiday.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Holiday not found", 404);

    await connectDB();
    const holiday = await Holiday.findByIdAndDelete(id).lean();
    if (!holiday) return jsonError("Holiday not found", 404);

    return NextResponse.json({ success: true, message: "Holiday deleted" });
  } catch (error) {
    console.error("Delete holiday error:", error);
    return jsonError("Failed to delete holiday", 500);
  }
}
