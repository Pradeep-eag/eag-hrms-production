import mongoose from "mongoose";
import Leave from "@/models/Leave";
import LeaveType from "@/models/LeaveType";
import Holiday from "@/models/Holiday";

export type LeaveBalance = {
  leaveType: string;
  name: string;
  annualQuota: number;
  approved: number;
  pending: number;
  remaining: number;
};

// Balance per active leave type for one employee and calendar year.
// Pending days are subtracted too, so they cannot be applied for twice.
export async function leaveBalances(employeeId: string, year: string): Promise<LeaveBalance[]> {
  const [types, used] = await Promise.all([
    LeaveType.find({ isActive: true }).sort({ name: 1 }).lean(),
    Leave.aggregate<{ _id: { type: unknown; status: string }; days: number }>([
      {
        $match: {
          employee: new mongoose.Types.ObjectId(employeeId),
          status: { $in: ["Pending", "Approved"] },
          startDate: { $gte: `${year}-01-01`, $lte: `${year}-12-31` },
        },
      },
      { $group: { _id: { type: "$leaveType", status: "$status" }, days: { $sum: "$days" } } },
    ]),
  ]);

  const usedDays = (typeId: string, status: string) =>
    used.find((u) => String(u._id.type) === typeId && u._id.status === status)?.days ?? 0;

  return types.map((t) => {
    const approved = usedDays(String(t._id), "Approved");
    const pending = usedDays(String(t._id), "Pending");
    return {
      leaveType: String(t._id),
      name: t.name,
      annualQuota: t.annualQuota,
      approved,
      pending,
      remaining: t.annualQuota - approved - pending,
    };
  });
}

export async function holidaySet(from: string, to: string) {
  const holidays = await Holiday.find({ date: { $gte: from, $lte: to } }).select("date").lean();
  return new Set(holidays.map((h) => h.date));
}
