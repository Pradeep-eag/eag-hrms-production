import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { notifyLeaveApplied, sendAfterResponse } from "@/lib/leave-notify";
import { initialApprovalStage, isFinalReviewer } from "@/lib/leave-flow";
import { authorize } from "@/lib/session";
import { escapeRegex, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { employeeFieldScope } from "@/lib/employee-scope";
import { isDateString } from "@/lib/attendance";
import {
  BALANCE_STATUSES,
  LEAVE_STATUSES,
  approvalStageOf,
  awaitingLabel,
  checkLeaveDates,
  leaveReviewAccess,
} from "@/lib/leave";
import { holidaySet, leaveBalances } from "@/lib/leave-balance";
import { clashingDays, countLeaveDays, eligibilityError, skipsTeamRule } from "@/lib/leave-policy";

import Employee from "@/models/Employee";
import Leave from "@/models/Leave";
import LeaveType from "@/models/LeaveType";

// "Thu, 10 Dec" for messages
const formatDay = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const MAX_PAGE_SIZE = 100;

// GET /api/leaves?mine=1&employee=&q=&status=&year=&page=&limit=
// mine=1 → my own leave. Otherwise → leave I may see (HR: all, manager: team + self).
export async function GET(request: Request) {
  const auth = await authorize(["leave.read"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { searchParams } = new URL(request.url);

    const scope = await employeeFieldScope(auth.user);
    if (!scope) {
      return NextResponse.json({
        success: true,
        leaves: [],
        total: 0,
        page: 1,
        limit: 0,
      });
    }

    const filters: Record<string, unknown>[] = [scope];

    if (searchParams.get("mine") === "1") {
      if (!auth.user.employeeId) {
        return NextResponse.json({
          success: true,
          leaves: [],
          total: 0,
          page: 1,
          limit: 0,
        });
      }
      filters.push({ employee: auth.user.employeeId });
    }

    const employee = searchParams.get("employee");
    if (employee) {
      if (!isValidObjectId(employee)) return jsonError("Invalid employee", 400);
      filters.push({ employee });
    }

    const q = searchParams.get("q")?.trim();
    if (q) {
      const pattern = new RegExp(escapeRegex(q), "i");
      const ids = await Employee.find({
        $or: [
          { firstName: pattern },
          { lastName: pattern },
          { employeeId: pattern },
        ],
      }).distinct("_id");

      filters.push({ employee: { $in: ids } });
    }

    const status = searchParams.get("status");
    if (status) {
      if (!(LEAVE_STATUSES as readonly string[]).includes(status)) {
        return jsonError("Invalid status", 400);
      }
      filters.push({ status });
    }

    const year = searchParams.get("year");
    if (year) {
      if (!/^\d{4}$/.test(year)) return jsonError("Invalid year", 400);
      filters.push({
        startDate: {
          $gte: `${year}-01-01`,
          $lte: `${year}-12-31`,
        },
      });
    }

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Number(searchParams.get("limit")) || 20)
    );
    const where = { $and: filters };

    const [leaves, total] = await Promise.all([
      Leave.find(where)
        .populate("employee", "employeeId firstName lastName reportingManager")
        .populate("leaveType", "name")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Leave.countDocuments(where),
    ]);

    // Tell the screen which stage each request is at and whether *this* user may
    // decide it now, so the buttons only show to the right person.
    const reviewer = {
      employeeId: auth.user.employeeId,
      canReviewLeave: auth.user.permissions.includes("leave.review"),
      isFinalReviewer: isFinalReviewer(auth.user),
    };

    const rows = leaves.map((l) => {
      const person = l.employee as unknown as {
        _id: unknown;
        employeeId: string;
        firstName: string;
        lastName: string;
        reportingManager?: unknown;
      } | null;
      const stage = approvalStageOf(l);

      // The reporting manager is used for the check only, not sent to the browser
      const employee = person
        ? { _id: person._id, employeeId: person.employeeId, firstName: person.firstName, lastName: person.lastName }
        : null;

      const canDecide =
        l.status === "Pending" &&
        person !== null &&
        leaveReviewAccess({
          stage,
          leaveEmployeeId: String(person._id),
          reportingManagerId: person.reportingManager ? String(person.reportingManager) : null,
          user: reviewer,
        }).allowed;

      return { ...l, employee, approvalStage: stage, awaiting: awaitingLabel(l.status, stage), canDecide };
    });

    return NextResponse.json({
      success: true,
      leaves: rows,
      total,
      page,
      limit,
    });
  } catch (error) {
    console.error("Get leaves error:", error);
    return jsonError("Failed to fetch leave requests", 500);
  }
}

// POST /api/leaves { leaveType, startDate, endDate, reason } (always for myself)
export async function POST(request: Request) {
  const auth = await authorize(["leave.apply"]);
  if (!auth.ok) return auth.response;

  const employeeId = auth.user.employeeId;
  if (!employeeId) {
    return jsonError("Your login is not linked to an employee record", 400);
  }

  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const { leaveType, startDate, endDate } = body ?? {};
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    if (!isValidObjectId(leaveType)) return jsonError("Select a leave type", 400);
    if (!isDateString(startDate) || !isDateString(endDate)) {
      return jsonError("Enter valid start and end dates", 400);
    }
    if (!reason) return jsonError("Please give a reason", 400);
    if (reason.length > 500) {
      return jsonError("Reason must be 500 characters or fewer", 400);
    }

    await connectDB();

    const [type, employee] = await Promise.all([
      LeaveType.findOne({ _id: leaveType, isActive: true }).lean(),
      Employee.findById(employeeId)
  .select("employmentStatus employmentType gender dateOfJoining reportingManager")
  .lean(),
    ]);

    if (!type) return jsonError("Select a valid leave type", 400);
    if (!employee || employee.employmentStatus === "Exited") {
  return jsonError("Exited employees cannot apply for leave", 403);
}

if (employee.employmentType !== "Full Time") {
  return jsonError(
    "The EAG Leave Policy applies to full-time employees only. Please contact HR if your employment type is incorrect.",
    403
  );
}

    // Calendar-day types (maternity) may be long and run into the next year.
    const dateError = checkLeaveDates(startDate, endDate, {
      maxDays: type.countCalendarDays ? type.annualQuota : 60,
      crossYear: Boolean(type.countCalendarDays),
    });
    if (dateError) return jsonError(dateError, 400);

    const days = countLeaveDays(
      startDate,
      endDate,
      await holidaySet(startDate, endDate),
      Boolean(type.countCalendarDays)
    );

   if (days === 0 && !type.countCalendarDays) {
  return jsonError("These dates are all weekends or holidays", 400);
}

    // Leave policy: gender, minimum service and career limits (e.g. maternity twice).
    let occasionsUsed = 0;

    if (type.maxOccasions) {
      const sameLimit = type.occasionGroup
        ? await LeaveType.find({ occasionGroup: type.occasionGroup }).distinct("_id")
        : [type._id];

      occasionsUsed = await Leave.countDocuments({
        employee: employeeId,
        leaveType: { $in: sameLimit },
        status: { $in: BALANCE_STATUSES },
      });
    }

    const notEligible = eligibilityError(
      type.name,
      {
        eligibleGender: type.eligibleGender ?? "",
        excludedGender: type.excludedGender ?? "",
        minServiceDays: type.minServiceDays ?? 0,
        maxOccasions: type.maxOccasions ?? 0,
      },
      {
        gender: employee.gender,
        joined: employee.dateOfJoining
          ? employee.dateOfJoining.toISOString().slice(0, 10)
          : null,
      },
      startDate,
      occasionsUsed
    );

    if (notEligible) return jsonError(notEligible, 400);

    const overlapping = await Leave.exists({
      employee: employeeId,
      status: { $in: BALANCE_STATUSES },
      startDate: { $lte: endDate },
      endDate: { $gte: startDate },
    });

    if (overlapping) {
      return jsonError("You already have leave applied for some of these dates", 409);
    }

    // One person per team per day, first come first served.
    // Sick, bereavement and maternity leave skip the check.
    if (employee.reportingManager && !skipsTeamRule(type.name)) {
      const teammates = await Employee.find({
        reportingManager: employee.reportingManager,
        _id: { $ne: employeeId },
        employmentStatus: { $ne: "Exited" },
      }).distinct("_id");

      if (teammates.length) {
        const teamLeaves = await Leave.find({
          employee: { $in: teammates },
          status: { $in: BALANCE_STATUSES },
          startDate: { $lte: endDate },
          endDate: { $gte: startDate },
        })
          .select("employee startDate endDate")
          .populate("employee", "firstName lastName")
          .lean();

        const clashes = clashingDays(
          startDate,
          endDate,
          teamLeaves,
          await holidaySet(startDate, endDate)
        );

        if (clashes.length) {
          const who = [
            ...new Set(
              teamLeaves
                .filter((l) =>
                  clashingDays(startDate, endDate, [l], new Set()).length
                )
                .map((l) => {
                  const p = l.employee as unknown as {
                    firstName?: string;
                    lastName?: string;
                  } | null;

                  return p ? `${p.firstName} ${p.lastName}` : "A teammate";
                })
            ),
          ].join(", ");

          const dates = clashes.map(formatDay).join(", ");

          return jsonError(
            `${who} from your team already applied for leave on ${dates}. Only one person in a team can be on leave on the same day, so please apply for leave on some other day.`,
            409
          );
        }
      }
    }

    // Two simultaneous applications could both pass this check.
    // A per-employee balance document with an atomic $inc would prevent that.
    const balances = await leaveBalances(employeeId, startDate.slice(0, 4));
    const balance = balances.find((b) => b.leaveType === String(type._id));

    // Loss of Pay only when general paid leave (Earned Leave) is used up.
    if (type.lastResort) {
      const stillAvailable = balances.filter(
        (b) =>
          b.isPaid &&
          b.proRata &&
          !b.eligibleGender &&
          !b.minServiceDays &&
          !b.lastResort &&
          b.remaining > 0
      );

      if (stillAvailable.length) {
        return jsonError(
          `${type.name} can only be used when no other leave is available. You still have ${stillAvailable
            .map((b) => `${b.remaining} day(s) of ${b.name}`)
            .join(", ")}.`,
          400
        );
      }
    }

    if (!balance || balance.remaining < days) {
      return jsonError(
        `Not enough ${type.name} balance: ${balance?.remaining ?? 0} day(s) left, ${days} requested`,
        400
      );
    }

    // The reporting manager decides first. With no manager who can approve,
    // the request goes straight to HR / Super Admin so it never waits for nobody.
    const approvalStage = await initialApprovalStage(employeeId, employee.reportingManager);

    const leave = await Leave.create({
      employee: employeeId,
      leaveType: type._id,
      startDate,
      endDate,
      days,
      reason,
      approvalStage,
      appliedBy: auth.user.id,
    });

    // Email whoever decides first, after the response has been sent.
    const applicantRole = auth.user.role;

    sendAfterResponse("Leave notification", () =>
      notifyLeaveApplied({
        employee: employeeId,
        startDate,
        endDate,
        days,
        reason,
        leaveTypeName: type.name,
        applicantRole,
        stage: approvalStage,
      })
    );

    return NextResponse.json(
      {
        success: true,
        message: `Leave applied for ${days} ${type.countCalendarDays ? "calendar" : "working"} day(s)`,
        leave,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Apply leave error:", error);
    return jsonError("Failed to apply for leave", 500);
  }
}