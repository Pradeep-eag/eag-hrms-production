
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { jsonError, readJson } from "@/lib/api";
import { isDateString, istDate } from "@/lib/attendance";
import DailyGoal from "@/models/DailyGoal";
import Employee from "@/models/Employee";

const HR_ROLES = ["HR", "SUPER_ADMIN"] as const;

function isHRRole(role: string) {
  return HR_ROLES.includes(role as (typeof HR_ROLES)[number]);
}

// GET /api/performance/daily-goals
// HR and Super Admin can view all employee goals.
// Employees can view only their own goals.
export async function GET() {
  const auth = await authorize([]);

  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const today = istDate();

    if (isHRRole(auth.user.role)) {
      const allowed = await authorize(["performance.goal.read.all"]);
      if (!allowed.ok) return allowed.response;

      const goals = await DailyGoal.find()
        .populate(
          "employee",
          "employeeId firstName lastName email department designation"
        )
        .sort({ date: -1, createdAt: -1 })
        .limit(500)
        .lean();

      const records = goals.map((goal) => ({
        ...goal,
        displayStatus:
          goal.status === "Completed"
            ? "Completed"
            : goal.date < today
              ? "Overdue"
              : "In Progress",
      }));

      return NextResponse.json(
        { success: true, goals: records, today },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (
      auth.user.role !== "EMPLOYEE" ||
      !auth.user.employeeId ||
      !auth.user.permissions.includes("performance.goal.submit.self")
    ) {
      return jsonError("You do not have permission to view daily goals.", 403);
    }

    const goals = await DailyGoal.find({
      employee: auth.user.employeeId,
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(200)
      .lean();

    const records = goals.map((goal) => ({
      ...goal,
      displayStatus:
        goal.status === "Completed"
          ? "Completed"
          : goal.date < today
            ? "Overdue"
            : "In Progress",
    }));

    return NextResponse.json(
      { success: true, goals: records, today },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("Get daily goals error:", error);
    return jsonError("Failed to fetch daily goals", 500);
  }
}

// POST /api/performance/daily-goals
// Creates a goal for the logged-in employee.
export async function POST(request: Request) {
  const auth = await authorize(["performance.goal.submit.self"]);
  if (!auth.ok) return auth.response;

  if (!auth.user.employeeId) {
    return jsonError("Your login is not linked to an employee record", 400);
  }

  try {
    const body = await readJson(request);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("Invalid request body", 400);
    }

    const data = body as Record<string, unknown>;

    const title = typeof data.title === "string" ? data.title.trim() : "";
    const description =
      typeof data.description === "string" ? data.description.trim() : "";
    const date = data.date;

    if (!title) {
      return jsonError("Enter a goal title", 400);
    }

    if (title.length > 150) {
      return jsonError("Goal title must be 150 characters or fewer", 400);
    }

    if (description.length > 1000) {
      return jsonError("Description must be 1000 characters or fewer", 400);
    }

    if (!isDateString(date)) {
      return jsonError("Select a valid goal date", 400);
    }

    await connectDB();

    const employeeExists = await Employee.exists({
      _id: auth.user.employeeId,
    });

    if (!employeeExists) {
      return jsonError("Your employee record could not be found", 404);
    }

    const goal = await DailyGoal.create({
      employee: auth.user.employeeId,
      title,
      description: description || undefined,
      date,
      status: "In Progress",
    });

    return NextResponse.json(
      {
        success: true,
        message: "Daily goal added successfully",
        goal,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create daily goal error:", error);
    return jsonError("Failed to create daily goal", 500);
  }
}
