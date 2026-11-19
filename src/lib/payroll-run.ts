import mongoose from "mongoose";
import type { AnyBulkWriteOperation } from "mongoose";
import { holidaySet } from "@/lib/leave-balance";
import { datesBetween, leaveDays } from "@/lib/leave";
import { computePay, monthBounds } from "@/lib/payroll";
import type { SessionUser } from "@/lib/session";
import Attendance from "@/models/Attendance";
import Employee from "@/models/Employee";
import Leave from "@/models/Leave";
import LeaveType from "@/models/LeaveType";
import Payslip, { type IPayslip } from "@/models/Payslip";
import SalaryStructure, { type ISalaryStructure } from "@/models/SalaryStructure";
import "@/models/Department";
import "@/models/Designation";

export type PayrollRunResult = {
  generated: number;
  skippedPublished: number;
  missingSalary: string[]; // "Name (EMP0001)" of employees with no salary set
};

// Creates or refreshes the Draft payslip of every current employee for a month.
// Published payslips are final and never touched.
//
// Loss of pay (LOP) = working days the employee was not paid for:
//   - days marked Absent in attendance
//   - approved leave of an unpaid leave type
//   - working days before their joining date
// shortcut: a day with no attendance record is treated as paid, because not
// every team checks in yet. Count missing days as LOP once check-in is enforced.
// shortcut: the salary in force on the last day of the month applies to the
// whole month; split the month if mid-month revisions become common.
export async function runPayroll(month: string, user: SessionUser): Promise<PayrollRunResult> {
  const { first, last } = monthBounds(month);
  const holidays = await holidaySet(first, last);
  const workingDays = leaveDays(first, last, holidays);
  const working = new Set(workingDays);

  // Exited employees get their final settlement through offboarding (Phase 9)
  const employees = await Employee.find({
  employmentStatus: { $ne: "Exited" },
  dateOfJoining: {
    $exists: true,
    $ne: null,
    $lte: new Date(`${last}T23:59:59Z`),
  },
})
    .select("employeeId firstName lastName dateOfJoining department designation")
    .populate("department", "name")
    .populate("designation", "name")
    .lean();
  const ids = employees.map((e) => e._id);

  const [structures, published, absences, unpaidTypes] = await Promise.all([
    SalaryStructure.find({ employee: { $in: ids }, effectiveFrom: { $lte: last } })
      .sort({ effectiveFrom: -1 })
      .lean(),
    Payslip.find({ month, status: "Published" }).distinct("employee"),
    Attendance.find({ employee: { $in: ids }, date: { $gte: first, $lte: last }, status: "Absent" })
      .select("employee date")
      .lean(),
    LeaveType.find({ isPaid: false }).distinct("_id"),
  ]);

  const unpaidLeaves = unpaidTypes.length
    ? await Leave.find({
        employee: { $in: ids },
        leaveType: { $in: unpaidTypes },
        status: "Approved",
        startDate: { $lte: last },
        endDate: { $gte: first },
      })
        .select("employee startDate endDate")
        .lean()
    : [];

  // The latest structure per employee (the list is sorted newest first)
  const salaryOf = new Map<string, (typeof structures)[number]>();
  for (const s of structures) if (!salaryOf.has(String(s.employee))) salaryOf.set(String(s.employee), s);

  const unpaidDays = new Map<string, Set<string>>();
  const markUnpaid = (employee: unknown, date: string) => {
    if (!working.has(date)) return;
    const key = String(employee);
    if (!unpaidDays.has(key)) unpaidDays.set(key, new Set());
    unpaidDays.get(key)!.add(date);
  };
  for (const a of absences) markUnpaid(a.employee, a.date);
  for (const l of unpaidLeaves) for (const d of datesBetween(l.startDate, l.endDate)) markUnpaid(l.employee, d);

  const publishedSet = new Set(published.map(String));
  const result: PayrollRunResult = { generated: 0, skippedPublished: 0, missingSalary: [] };
  const ops: AnyBulkWriteOperation<IPayslip>[] = [];

  for (const e of employees) {
    const id = String(e._id);
    const name = `${e.firstName} ${e.lastName}`;
    if (publishedSet.has(id)) {
      result.skippedPublished++;
      continue;
    }
    const salary = salaryOf.get(id) as (ISalaryStructure & { _id: unknown }) | undefined;
    if (!salary) {
      result.missingSalary.push(`${name} (${e.employeeId})`);
      continue;
    }

    if (!e.dateOfJoining) continue;

    const joined = e.dateOfJoining.toISOString().slice(0, 10);
    for (const d of workingDays) if (d < joined) markUnpaid(e._id, d);

    const pay = computePay(salary, workingDays.length, unpaidDays.get(id)?.size ?? 0);
    const ref = (v: unknown) => (v as { name?: string } | null)?.name;

    ops.push({
      updateOne: {
        // Never matches a Published payslip; if one appeared since the check above,
        // the upsert hits the unique index and is skipped below
        filter: { employee: e._id, month, status: { $ne: "Published" } },
        update: {
          $set: {
            salaryStructure: salary._id,
            employeeCode: e.employeeId,
            employeeName: name,
            designation: ref(e.designation),
            department: ref(e.department),
            basic: salary.basic,
            allowances: salary.allowances,
            deductions: salary.deductions,
            ...pay,
            paymentMode: salary.paymentMode,
            bankName: salary.bankName,
            accountLast4: salary.accountNumber?.slice(-4),
            status: "Draft",
            generatedBy: new mongoose.Types.ObjectId(user.id),
          },
        },
        upsert: true,
      },
    } as AnyBulkWriteOperation<IPayslip>);
    result.generated++;
  }

  if (ops.length) {
    try {
      await Payslip.bulkWrite(ops, { ordered: false });
    } catch (error) {
      const writeErrors = (error as { writeErrors?: { code?: number }[] }).writeErrors;
      if (!writeErrors?.length || writeErrors.some((w) => w.code !== 11000)) throw error;
      result.generated -= writeErrors.length;
      result.skippedPublished += writeErrors.length;
    }
  }
  return result;
}
