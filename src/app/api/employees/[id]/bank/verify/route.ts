import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError } from "@/lib/api";
import BankAccount from "@/models/BankAccount";

type RouteContext = { params: Promise<{ id: string }> };

// POST /api/employees/:id/bank/verify — HR confirms pending bank details.
// Nobody verifies their own account.
export async function POST(_request: Request, context: RouteContext) {
  const auth = await authorize(["bank.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Employee not found", 404);
    if (auth.user.employeeId === id) {
      return jsonError("You cannot verify your own bank details. Another HR user or the Super Admin must do it.", 403);
    }

    await connectDB();
    const bank = await BankAccount.findOneAndUpdate(
      { employee: id, status: "Pending" },
      { $set: { status: "Verified", verifiedBy: auth.user.id, verifiedAt: new Date() } },
      { returnDocument: "after" }
    ).lean();
    if (!bank) {
      const exists = await BankAccount.exists({ employee: id });
      return exists ? jsonError("These bank details are already verified", 400) : jsonError("No bank details to verify", 404);
    }
    return NextResponse.json({ success: true, message: "Bank details verified" });
  } catch (error) {
    console.error("Verify bank details error:", error);
    return jsonError("Failed to verify bank details", 500);
  }
}
