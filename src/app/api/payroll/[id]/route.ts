import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError } from "@/lib/api";
import Payslip from "@/models/Payslip";

type RouteContext = { params: Promise<{ id: string }> };

// DELETE /api/payroll/:id  — removes a Draft payslip. Published ones are kept for history.
export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await authorize(["payroll.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Payslip not found", 404);

    await connectDB();
    const deleted = await Payslip.findOneAndDelete({ _id: id, status: "Draft" }).lean();
    if (!deleted) {
      const exists = await Payslip.exists({ _id: id });
      return exists ? jsonError("A published payslip cannot be deleted", 400) : jsonError("Payslip not found", 404);
    }
    return NextResponse.json({ success: true, message: "Draft payslip deleted" });
  } catch (error) {
    console.error("Delete payslip error:", error);
    return jsonError("Failed to delete payslip", 500);
  }
}
