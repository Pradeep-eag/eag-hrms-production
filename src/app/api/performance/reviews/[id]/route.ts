import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { validateReview } from "@/lib/performance-review";
import { ownReviewFilter, reviewWriteFilter } from "@/lib/performance-review-access";
import PerformanceReview from "@/models/PerformanceReview";
import "@/models/Employee";
import "@/models/User";

type RouteContext = { params: Promise<{ id: string }> };

// GET /api/performance/reviews/:id — a review I write, or my own shared one
export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorize(["performance.review.write", "performance.review.read.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Review not found", 404);

    await connectDB();
    const allowed = [await reviewWriteFilter(auth.user), ownReviewFilter(auth.user)].filter(
      (f): f is Record<string, unknown> => f !== null
    );
    if (!allowed.length) return jsonError("Review not found", 404);

    const review = await PerformanceReview.findOne({ $and: [{ _id: id }, { $or: allowed }] })
      .populate("employee", "employeeId firstName lastName")
      .populate("createdBy", "name")
      .populate("sharedBy", "name")
      .lean();
    // Same 404 for "missing" and "not yours", so IDs cannot be probed
    if (!review) return jsonError("Review not found", 404);

    return NextResponse.json({ success: true, review }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Get review error:", error);
    return jsonError("Failed to fetch the review", 500);
  }
}

// PUT /api/performance/reviews/:id — edit a Draft (same fields as create; the employee cannot change)
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["performance.review.write"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Review not found", 404);

    const { data, error } = validateReview(await readJson(request));
    if (error || !data) return jsonError(error ?? "Invalid input", 400);

    await connectDB();
    const scope = await reviewWriteFilter(auth.user);
    if (!scope) return jsonError("Review not found", 404);

    const review = await PerformanceReview.findOneAndUpdate(
      { $and: [{ _id: id, status: "Draft" }, scope] },
      { $set: { ...data, updatedBy: auth.user.id } },
      { returnDocument: "after", runValidators: true }
    ).lean();
    if (!review) {
      const exists = await PerformanceReview.exists({ $and: [{ _id: id }, scope] });
      return exists
        ? jsonError("This review has been shared and can no longer be edited", 400)
        : jsonError("Review not found", 404);
    }
    return NextResponse.json({ success: true, message: "Draft saved", review });
  } catch (error) {
    console.error("Update review error:", error);
    return jsonError("Failed to save the review", 500);
  }
}

// DELETE /api/performance/reviews/:id — only Drafts; shared reviews are kept as records
export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await authorize(["performance.review.write"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Review not found", 404);

    await connectDB();
    const scope = await reviewWriteFilter(auth.user);
    if (!scope) return jsonError("Review not found", 404);

    const deleted = await PerformanceReview.findOneAndDelete({ $and: [{ _id: id, status: "Draft" }, scope] }).lean();
    if (!deleted) {
      const exists = await PerformanceReview.exists({ $and: [{ _id: id }, scope] });
      return exists ? jsonError("A shared review cannot be deleted", 400) : jsonError("Review not found", 404);
    }
    return NextResponse.json({ success: true, message: "Draft review deleted" });
  } catch (error) {
    console.error("Delete review error:", error);
    return jsonError("Failed to delete the review", 500);
  }
}
