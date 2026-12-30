import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { escapeRegex, isValidObjectId, jsonError } from "@/lib/api";
import { isDateString, istDate } from "@/lib/attendance";
import { employeeReadScope } from "@/lib/employee-access";
import { MAX_CALENDAR_DAYS, addDays, calendarSummary, leaveCode, type CalendarLeave } from "@/lib/leave-calendar";
import { approvalStageOf, awaitingLabel, datesBetween, leaveReviewAccess } from "@/lib/leave";
import { isFinalReviewer } from "@/lib/leave-flow";
import Department from "@/models/Department";
import Employee from "@/models/Employee";
import Holiday from "@/models/Holiday";
import Leave from "@/models/Leave";
import "@/models/Designation";
import "@/models/LeaveType";

const MAX_PEOPLE = 500;

type PopulatedLeave = {
  _id: unknown;
  employee: unknown;
  leaveType?: { name?: string; countCalendarDays?: boolean } | null;
  status: "Approved" | "Pending";
  approvalStage?: string | null;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
};

const toCalendarLeave = (l: PopulatedLeave): CalendarLeave => {
  const type = l.leaveType?.name ?? "Leave";
  return {
    _id: String(l._id),
    employee: String(l.employee),
    type,
    code: leaveCode(type),
    status: l.status,
    startDate: l.startDate,
    endDate: l.endDate,
    days: l.days,
    reason: l.reason,
    countCalendarDays: Boolean(l.leaveType?.countCalendarDays),
  };
};

// GET /api/leaves/calendar?from=2026-11-01&to=2026-11-30&department=&location=&q=
// Who is on approved or pending leave, day by day, for the people I may see
// (HR: everyone, Manager / Team Manager: their team and themselves).
export async function GET(request: Request) {
  const auth = await authorize(["leave.read"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from") ?? "";
    const to = searchParams.get("to") ?? "";
    if (!isDateString(from) || !isDateString(to) || to < from) return jsonError("Invalid date range", 400);
    if (datesBetween(from, to).length > MAX_CALENDAR_DAYS) return jsonError(`At most ${MAX_CALENDAR_DAYS} days at a time`, 400);

    const scope = employeeReadScope(auth.user);
    if (!scope) return jsonError("You do not have permission to do this", 403);

    await connectDB();
    const base = { $and: [scope, { employmentStatus: { $ne: "Exited" } }] };

    // Filter choices come from everyone in scope, before filtering
    const [departmentIds, locations] = await Promise.all([
      Employee.distinct("department", base),
      Employee.distinct("workLocation", base),
    ]);
    const departments = await Department.find({ _id: { $in: departmentIds } }).select("name").sort({ name: 1 }).lean();

    const filters: Record<string, unknown>[] = [...base.$and];
    const department = searchParams.get("department");
    if (department) {
      if (!isValidObjectId(department)) return jsonError("Invalid department", 400);
      filters.push({ department });
    }
    const location = searchParams.get("location");
    if (location) filters.push({ workLocation: location });
    const q = searchParams.get("q")?.trim();
    if (q) {
      const pattern = new RegExp(escapeRegex(q), "i");
      filters.push({ $or: [{ firstName: pattern }, { lastName: pattern }, { employeeId: pattern }] });
    }

    const people = await Employee.find({ $and: filters })
      .select("employeeId firstName lastName designation department workLocation reportingManager")
      .populate("designation", "name")
      .populate("department", "name")
      .sort({ firstName: 1, lastName: 1 })
      .limit(MAX_PEOPLE + 1)
      .lean();
    const truncated = people.length > MAX_PEOPLE;
    const shown = people.slice(0, MAX_PEOPLE);
    const ids = shown.map((p) => p._id);

    const today = istDate();
    const live = { $in: ["Approved", "Pending"] as ("Approved" | "Pending")[] };
    const [rangeLeaves, soonLeaves, holidays] = await Promise.all([
      Leave.find({ employee: { $in: ids }, status: live, startDate: { $lte: to }, endDate: { $gte: from } })
        .populate("leaveType", "name countCalendarDays")
        .sort({ startDate: 1 })
        .lean(),
      // For the summary: today, the coming week, and every pending request
      Leave.find({
        employee: { $in: ids },
        endDate: { $gte: today },
        $or: [{ status: "Pending" }, { status: "Approved", startDate: { $lte: addDays(today, 7) } }],
      })
        .select("employee status startDate endDate days reason")
        .lean(),
      Holiday.find({ date: { $gte: from, $lte: to } }).select("date name").sort({ date: 1 }).lean(),
    ]);

    // Which stage each open request is at, and whether this user may decide it now
    const managerOf = new Map(people.map((p) => [String(p._id), p.reportingManager ? String(p.reportingManager) : null]));
    const reviewer = {
      employeeId: auth.user.employeeId,
      canReviewLeave: auth.user.permissions.includes("leave.review"),
      isFinalReviewer: isFinalReviewer(auth.user),
    };
    const withStage = (l: PopulatedLeave): CalendarLeave => {
      const base = toCalendarLeave(l);
      if (l.status !== "Pending") return base;
      const stage = approvalStageOf(l);
      return {
        ...base,
        awaiting: awaitingLabel(l.status, stage),
        canDecide: leaveReviewAccess({
          stage,
          leaveEmployeeId: base.employee,
          reportingManagerId: managerOf.get(base.employee) ?? null,
          user: reviewer,
        }).allowed,
      };
    };

    const name = (ref: unknown) => (ref as { name?: string } | null)?.name ?? "";
    return NextResponse.json({
      success: true,
      today,
      employees: shown.map((p) => ({
        _id: String(p._id),
        employeeId: p.employeeId,
        name: `${p.firstName} ${p.lastName}`,
        designation: name(p.designation),
        department: name(p.department),
        location: p.workLocation ?? "",
      })),
      truncated,
      leaves: (rangeLeaves as unknown as PopulatedLeave[]).map(withStage),
      holidays: holidays.map((h) => ({ date: h.date, name: h.name })),
      summary: calendarSummary((soonLeaves as unknown as PopulatedLeave[]).map(toCalendarLeave), today),
      filters: {
        departments: departments.map((d) => ({ _id: String(d._id), name: d.name })),
        locations: (locations as (string | null)[]).filter((l): l is string => Boolean(l)).sort(),
      },
    });
  } catch (error) {
    console.error("Leave calendar error:", error);
    return jsonError("Failed to load the leave calendar", 500);
  }
}