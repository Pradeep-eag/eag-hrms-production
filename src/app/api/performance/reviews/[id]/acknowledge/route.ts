import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { validateEmployeeFeedback } from "@/lib/performance-review";
import PerformanceReview from "@/models/PerformanceReview";

type RouteContext = { params: Promise<{ id: string }> };

// POST /api/performance/reviews/:id/acknowledge  { employeeFeedback }
// The reviewed employee responds to a Shared review; it then becomes final.
export async function POST(request: Request, context: RouteContext) {
  const auth = await authorize(["performance.review.read.self"]);
  if (!auth.ok) return auth.response;
  if (!auth.user.employeeId) return jsonError("Review not found", 404);

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Review not found", 404);

    const { data: employeeFeedback, error } = validateEmployeeFeedback(await readJson(request));
    if (error || !employeeFeedback) return jsonError(error ?? "Invalid input", 400);

    await connectDB();
    const review = await PerformanceReview.findOneAndUpdate(
      { _id: id, employee: auth.user.employeeId, status: "Shared" },
      { $set: { employeeFeedback, status: "Acknowledged", acknowledgedAt: new Date() } },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!review) {
      const own = await PerformanceReview.exists({ _id: id, employee: auth.user.employeeId, status: "Acknowledged" });
      return own ? jsonError("You have already responded to this review", 400) : jsonError("Review not found", 404);
    }
    return NextResponse.json({ success: true, message: "Thank you. Your feedback has been added to the review.", review });
  } catch (error) {
    console.error("Acknowledge review error:", error);
    return jsonError("Failed to save your feedback", 500);
  }
}
