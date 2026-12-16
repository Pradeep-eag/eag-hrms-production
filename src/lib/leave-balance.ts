
import mongoose from "mongoose";
import Leave from "@/models/Leave";
import LeaveType from "@/models/LeaveType";
import Holiday from "@/models/Holiday";
import Employee from "@/models/Employee";
import { DEFAULT_RULES, carriedInto, entitlementFor, type LeaveRules } from "@/lib/leave-policy";

export type LeaveBalance = LeaveRules & {
  leaveType: string;
  name: string;
  entitlement: number;
  carriedForward: number;
  annualQuota: number;
  approved: number;
  pending: number;
  remaining: number;
};

const toDate = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

// Balance per active leave type for one employee and calendar year.
// Pending days are subtracted too, so they cannot be applied for twice.
// Types the employee cannot take are left out.
export async function leaveBalances(employeeId: string, year: string): Promise<LeaveBalance[]> {
  const employee = new mongoose.Types.ObjectId(employeeId);
  const y = Number(year);

  const [types, person, used, pastApproved] = await Promise.all([
    LeaveType.find({ isActive: true }).sort({ name: 1 }).lean(),
    Employee.findById(employee)
  .select("gender dateOfJoining employmentType")
  .lean(),
    Leave.aggregate<{ _id: { type: unknown; status: string }; days: number }>([
      {
        $match: {
          employee,
          status: { $in: ["Pending", "Approved"] },
          startDate: { $gte: `${year}-01-01`, $lte: `${year}-12-31` },
        },
      },
      { $group: { _id: { type: "$leaveType", status: "$status" }, days: { $sum: "$days" } } },
    ]),
    Leave.aggregate<{ _id: { type: unknown; year: string }; days: number }>([
      {
        $match: {
          employee,
          status: "Approved",
          startDate: { $lt: `${year}-01-01`, $gte: `${y - 11}-01-01` },
        },
      },
      {
        $group: {
          _id: { type: "$leaveType", year: { $substr: ["$startDate", 0, 4] } },
          days: { $sum: "$days" },
        },
      },
    ]),
  ]);

  const joined = toDate(person?.dateOfJoining);

  const usedDays = (typeId: string, status: string) =>
    used.find((u) => String(u._id.type) === typeId && u._id.status === status)?.days ?? 0;

  return types
    .filter(
  (t) =>
    person?.employmentType === "Full Time" &&
    (!t.eligibleGender || !person?.gender || t.eligibleGender === person.gender) &&
    (!t.excludedGender || !person?.gender || t.excludedGender !== person.gender)
)
    .map((t) => {
      const rules: LeaveRules = { ...DEFAULT_RULES, ...pick(t), annualQuota: t.annualQuota };
      const id = String(t._id);

      const history = new Map<number, number>(
        pastApproved
          .filter((p) => String(p._id.type) === id)
          .map((p) => [Number(p._id.year), p.days])
      );

      const entitlement = entitlementFor(rules, y, joined);
      const carriedForward = carriedInto(rules, y, joined, history);
      const approved = usedDays(id, "Approved");
      const pending = usedDays(id, "Pending");
      const total = entitlement + carriedForward;

      return {
        ...rules,
        leaveType: id,
        name: t.name,
        entitlement,
        carriedForward,
        annualQuota: total,
        approved,
        pending,
        remaining: total - approved - pending,
      };
    });
}

// The rule fields of a stored leave type (older documents may lack some).
function pick(t: Partial<LeaveRules>): Partial<LeaveRules> {
  const out: Partial<LeaveRules> = {};

  for (const key of Object.keys(DEFAULT_RULES) as (keyof typeof DEFAULT_RULES)[]) {
    if (t[key] !== undefined && t[key] !== null) {
      (out as Record<string, unknown>)[key] = t[key];
    }
  }

  return out;
}

export async function holidaySet(from: string, to: string) {
  const holidays = await Holiday.find({ date: { $gte: from, $lte: to } })
    .select("date")
    .lean();

  return new Set(holidays.map((h) => h.date));
}
