
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { jsonError, readJson } from "@/lib/api";
import { isDateString, istDate } from "@/lib/attendance";
import { employeeFieldScope } from "@/lib/employee-scope";
import type { Permission } from "@/lib/permissions";
import DailyGoal from "@/models/DailyGoal";
import Employee from "@/models/Employee";

// GET /api/performance/daily-goals            → goals I may see:
//   HR / Super Admin (goal.read.all): everyone
//   Manager (goal.read.team): their direct reports and themselves
//   Employee (goal.submit.self): only their own
// GET /api/performance/daily-goals?mine=1     → only my own goals
export async function GET(request: Request) {
  const auth = await authorize([
    "performance.goal.read.all",
    "performance.goal.read.team",
    "performance.goal.submit.self",
  ]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const today = istDate();
    const mine = new URL(request.url).searchParams.get("mine") === "1";
    const can = (p: Permission) => auth.user.permissions.includes(p);

    let filter: Record<string, unknown>;
    if (mine || !(can("performance.goal.read.all") || can("performance.goal.read.team"))) {
      if (!auth.user.employeeId) {
        return NextResponse.json({ success: true, goals: [], today });
      }
      filter = { employee: auth.user.employeeId };
    } else {
      // Same all / team+self scope as attendance and leave
      const scope = await employeeFieldScope(auth.user);
      if (!scope) return NextResponse.json({ success: true, goals: [], today });
      filter = scope;
    }

    const goals = await DailyGoal.find(filter)
      .populate("employee", "employeeId firstName lastName email department designation")
      .populate("remarkBy", "name")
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
    } catch (error) {
    console.error("Get daily goals error:", error);
    console.error(
      "Get daily goals error details:",
      error instanceof Error ? error.stack : String(error)
    );
    return jsonError("Failed to fetch daily goals", 500);
  }
}

// POST /api/performance/daily-goals
// Creates a goal for the logged-in employee.
export async function POST(request: Request) {
    console.log("[DAILY GOALS] GET request received");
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
  console.error("Get daily goals error:", error);
  console.error(
    "Get daily goals error details:",
    error instanceof Error ? error.stack : String(error)
  );
  return jsonError("Failed to fetch daily goals", 500);
  }
}
