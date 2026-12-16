import mongoose, { Schema, Document, Model } from "mongoose";
import { REVIEW_STATUSES, type Kpi, type ReviewStatus } from "@/lib/performance-review";

// A formal performance review of one employee for a period (spec section 12)
export interface IPerformanceReview extends Document {
  employee: mongoose.Types.ObjectId;
  title: string; // e.g. "Q4 2026 Review"
  periodStart: string; // "YYYY-MM-DD"
  periodEnd: string;
  goals?: string;
  kpis: Kpi[];
  managerFeedback?: string;
  overallComments?: string;
  rating?: number | null; // 1–5
  employeeFeedback?: string;
  status: ReviewStatus;
  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId;
  sharedBy?: mongoose.Types.ObjectId;
  sharedAt?: Date;
  acknowledgedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const KpiSchema = new Schema<Kpi>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    target: { type: String, trim: true, maxlength: 100, default: "" },
    result: { type: String, trim: true, maxlength: 200, default: "" },
    rating: { type: Number, min: 1, max: 5, default: null },
  },
  { _id: false }
);

const PerformanceReviewSchema = new Schema<IPerformanceReview>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    periodStart: { type: String, required: true },
    periodEnd: { type: String, required: true },
    goals: { type: String, trim: true, maxlength: 2000 },
    kpis: { type: [KpiSchema], default: [] },
    managerFeedback: { type: String, trim: true, maxlength: 3000 },
    overallComments: { type: String, trim: true, maxlength: 3000 },
    rating: { type: Number, min: 1, max: 5, default: null },
    employeeFeedback: { type: String, trim: true, maxlength: 3000 },
    status: { type: String, enum: REVIEW_STATUSES, default: "Draft" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sharedBy: { type: Schema.Types.ObjectId, ref: "User" },
    sharedAt: Date,
    acknowledgedAt: Date,
  },
  { timestamps: true }
);

PerformanceReviewSchema.index({ employee: 1, periodEnd: -1 });
PerformanceReviewSchema.index({ status: 1, updatedAt: -1 });

const PerformanceReview: Model<IPerformanceReview> =
  mongoose.models.PerformanceReview ||
  mongoose.model<IPerformanceReview>("PerformanceReview", PerformanceReviewSchema);

export default PerformanceReview;
