import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { REVIEW_STATUSES, validateReview } from "@/lib/performance-review";
import { canReviewEmployee, ownReviewFilter, reviewWriteFilter } from "@/lib/performance-review-access";
import PerformanceReview from "@/models/PerformanceReview";
import "@/models/Employee";
import "@/models/User";

// GET /api/performance/reviews?mine=1&status=&employee=
// mine=1 → my own shared reviews. Otherwise → reviews I write (HR: everyone,
// manager: direct reports), drafts included.
export async function GET(request: Request) {
  const auth = await authorize(["performance.review.write", "performance.review.read.self"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { searchParams } = new URL(request.url);

    const base =
      searchParams.get("mine") === "1" || !auth.user.permissions.includes("performance.review.write")
        ? ownReviewFilter(auth.user)
        : await reviewWriteFilter(auth.user);
    if (!base) return NextResponse.json({ success: true, reviews: [] });
    const filters: Record<string, unknown>[] = [base];

    const status = searchParams.get("status");
    if (status) {
      if (!(REVIEW_STATUSES as readonly string[]).includes(status)) return jsonError("Invalid status", 400);
      filters.push({ status });
    }
    const employee = searchParams.get("employee");
    if (employee) {
      if (!isValidObjectId(employee)) return jsonError("Invalid employee", 400);
      filters.push({ employee });
    }

    const reviews = await PerformanceReview.find({ $and: filters })
      .populate("employee", "employeeId firstName lastName")
      .populate("createdBy", "name")
      .populate("sharedBy", "name")
      .sort({ periodEnd: -1, updatedAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json({ success: true, reviews }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Get reviews error:", error);
    return jsonError("Failed to fetch performance reviews", 500);
  }
}

// POST /api/performance/reviews  { employee, title, periodStart, periodEnd, goals, kpis, managerFeedback, overallComments, rating }
// Starts a review as a Draft.
export async function POST(request: Request) {
  const auth = await authorize(["performance.review.write"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await readJson(request);
    const employee = (body as { employee?: unknown } | null)?.employee;
    if (!isValidObjectId(employee)) return jsonError("Choose an employee", 400);

    const { data, error } = validateReview(body);
    if (error || !data) return jsonError(error ?? "Invalid input", 400);

    await connectDB();
    if (!(await canReviewEmployee(auth.user, employee))) {
      return jsonError(
        auth.user.employeeId === employee
          ? "You cannot review yourself"
          : "You can only review active employees who report to you",
        403
      );
    }

    const review = await PerformanceReview.create({
      ...data,
      employee,
      status: "Draft",
      createdBy: auth.user.id,
      updatedBy: auth.user.id,
    });
    return NextResponse.json(
      { success: true, message: "Review saved as a draft. Share it when it is ready.", review },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create review error:", error);
    return jsonError("Failed to create the review", 500);
  }
}
