import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { maskAccountNumber, validateBank } from "@/lib/bank";
import { canAccessBank, saveBank } from "@/lib/bank-store";
import BankAccount from "@/models/BankAccount";
import Employee from "@/models/Employee";
import "@/models/User";

type RouteContext = { params: Promise<{ id: string }> };

// GET /api/employees/:id/bank → { bank, canVerify }
// HR sees the full account number and the change history; the employee sees
// their own with the number masked. Anyone else gets 404.
export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorize(["bank.manage", "bank.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id) || !canAccessBank(auth.user, id)) return jsonError("Employee not found", 404);

    await connectDB();
    if (!(await Employee.exists({ _id: id }))) return jsonError("Employee not found", 404);

    const isHr = auth.user.permissions.includes("bank.manage");
    const bank = await BankAccount.findOne({ employee: id })
      .populate("updatedBy", "name")
      .populate("verifiedBy", "name")
      .populate("history.changedBy", "name")
      .lean();

    return NextResponse.json(
      {
        success: true,
        bank: bank
          ? {
              ...bank,
              accountNumber: isHr ? bank.accountNumber : maskAccountNumber(bank.accountNumber),
              history: isHr ? bank.history : [],
            }
          : null,
        canVerify: Boolean(bank && bank.status === "Pending" && isHr && auth.user.employeeId !== id),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("Get bank details error:", error);
    return jsonError("Failed to fetch bank details", 500);
  }
}

// PUT /api/employees/:id/bank  { accountHolderName, bankName, accountNumber, confirmAccountNumber, ifsc, branch, accountType }
// The employee (own) or HR. An employee's change waits for HR to verify it.
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["bank.manage", "bank.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id) || !canAccessBank(auth.user, id)) return jsonError("Employee not found", 404);

    const body = (await readJson(request)) as Record<string, unknown> | null;
    // The form always asks for the number twice
    if (body && body.confirmAccountNumber === undefined) return jsonError("Enter the account number again to confirm it", 400);
    const { data, error } = validateBank(body);
    if (error || !data) return jsonError(error ?? "Invalid input", 400);

    await connectDB();
    const employee = await Employee.findById(id).select("employmentStatus").lean();
    if (!employee) return jsonError("Employee not found", 404);
    if (employee.employmentStatus === "Exited") return jsonError("This employee has exited", 400);

    const { result, bank } = await saveBank(auth.user, id, data);
    if (result === "unchanged") return NextResponse.json({ success: true, message: "Nothing changed" });

    return NextResponse.json({
      success: true,
      message:
        bank?.status === "Verified"
          ? "Bank details saved and verified"
          : "Bank details saved. HR will verify them before they are used for salary.",
    });
  } catch (error) {
    console.error("Save bank details error:", error);
    return jsonError("Failed to save bank details", 500);
  }
}
