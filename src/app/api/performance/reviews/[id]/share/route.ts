import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError } from "@/lib/api";
import { readyToShare } from "@/lib/performance-review";
import { reviewWriteFilter } from "@/lib/performance-review-access";
import PerformanceReview from "@/models/PerformanceReview";

type RouteContext = { params: Promise<{ id: string }> };

// POST /api/performance/reviews/:id/share — Draft → Shared. The employee can
// now see the review and respond; reviewers can no longer edit it.
export async function POST(_request: Request, context: RouteContext) {
  const auth = await authorize(["performance.review.write"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Review not found", 404);

    await connectDB();
    const scope = await reviewWriteFilter(auth.user);
    if (!scope) return jsonError("Review not found", 404);

    const review = await PerformanceReview.findOne({ $and: [{ _id: id }, scope] }).lean();
    if (!review) return jsonError("Review not found", 404);
    if (review.status !== "Draft") return jsonError("This review has already been shared", 400);

    const notReady = readyToShare({ rating: review.rating ?? null, managerFeedback: review.managerFeedback ?? "" });
    if (notReady) return jsonError(notReady, 400);

    // status: "Draft" in the filter makes a double click share only once
    const shared = await PerformanceReview.findOneAndUpdate(
      { _id: id, status: "Draft" },
      { $set: { status: "Shared", sharedBy: auth.user.id, sharedAt: new Date(), updatedBy: auth.user.id } },
      { returnDocument: "after" }
    ).lean();
    if (!shared) return jsonError("This review has already been shared", 400);

    return NextResponse.json({ success: true, message: "Review shared with the employee", review: shared });
  } catch (error) {
    console.error("Share review error:", error);
    return jsonError("Failed to share the review", 500);
  }
}
