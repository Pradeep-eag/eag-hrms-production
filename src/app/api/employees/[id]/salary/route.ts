import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { istDate } from "@/lib/attendance";
import { canEditSalary, canReadPayroll } from "@/lib/payroll-access";
import { maskAccount, validateSalary } from "@/lib/payroll";
import Employee from "@/models/Employee";
import SalaryStructure from "@/models/SalaryStructure";

type RouteContext = { params: Promise<{ id: string }> };

// GET /api/employees/:id/salary → { current, history, canEdit }
// Payroll staff see everyone's salary; an employee sees only their own, with
// the bank account masked. Managers get 404 like any record they cannot see.
export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorize(["payroll.manage", "payroll.read.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id) || !canReadPayroll(auth.user, id)) return jsonError("Employee not found", 404);

    await connectDB();
    if (!(await Employee.exists({ _id: id }))) return jsonError("Employee not found", 404);

    const isPayroll = auth.user.permissions.includes("payroll.manage");
    const history = (
      await SalaryStructure.find({ employee: id })
        .populate("createdBy", "name")
        .sort({ effectiveFrom: -1 })
        .lean()
    ).map((s) => (isPayroll ? s : { ...s, accountNumber: maskAccount(s.accountNumber) }));

    const today = istDate();
    const current = history.find((s) => s.effectiveFrom <= today) ?? null;

    return NextResponse.json({ success: true, current, history, canEdit: canEditSalary(auth.user, id) });
  } catch (error) {
    console.error("Get salary error:", error);
    return jsonError("Failed to fetch salary", 500);
  }
}

// POST /api/employees/:id/salary  { effectiveFrom, basic, allowances, deductions, paymentMode, ... }
// A revision is a new record from its effective date; earlier ones stay as history.
export async function POST(request: Request, context: RouteContext) {
  const auth = await authorize(["payroll.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Employee not found", 404);
    if (!canEditSalary(auth.user, id)) {
      return jsonError("You cannot change your own salary. Another HR user or the Super Admin must do it.", 403);
    }

    const { data, error } = validateSalary(await readJson(request));
    if (error || !data) return jsonError(error ?? "Invalid input", 400);

    await connectDB();
    const employee = await Employee.findById(id).select("employmentStatus dateOfJoining").lean();
    if (!employee) return jsonError("Employee not found", 404);
    if (employee.employmentStatus === "Exited") {
  return jsonError("This employee has exited", 400);
}

if (!employee.dateOfJoining) {
  return jsonError("Add the employee's date of joining before setting up salary", 400);
}

if (data.effectiveFrom < employee.dateOfJoining.toISOString().slice(0, 10)) {
  return jsonError("The salary cannot start before the joining date", 400);
}

    const salary = await SalaryStructure.create({ ...data, employee: id, createdBy: auth.user.id });
    return NextResponse.json({ success: true, message: "Salary saved", salary }, { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return jsonError("A salary already starts on this date. Choose another effective date.", 409);
    }
    console.error("Create salary error:", error);
    return jsonError("Failed to save salary", 500);
  }
}
