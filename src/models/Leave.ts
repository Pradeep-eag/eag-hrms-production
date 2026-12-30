import mongoose, { Schema, Document, Model } from "mongoose";
import { APPROVAL_STAGES, LEAVE_STATUSES, type ApprovalStage, type LeaveStatus } from "@/lib/leave";

// A leave application (spec section 9)
export interface ILeave extends Document {
  employee: mongoose.Types.ObjectId;
  leaveType: mongoose.Types.ObjectId;
  startDate: string; // "YYYY-MM-DD"
  endDate: string;
  days: number; // working days, fixed when applying
  reason: string;
  status: LeaveStatus;
  // Where a Pending request is waiting: the reporting manager, or HR / Super Admin
  // (after the manager approved, or when the employee has no manager who can approve)
  approvalStage?: ApprovalStage;
  managerReviewedBy?: mongoose.Types.ObjectId;
  managerReviewedAt?: Date;
  managerRemarks?: string;
  appliedBy: mongoose.Types.ObjectId;
  reviewedBy?: mongoose.Types.ObjectId;
  remarks?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const LeaveSchema = new Schema<ILeave>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    leaveType: { type: Schema.Types.ObjectId, ref: "LeaveType", required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    days: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: LEAVE_STATUSES, default: "Pending" },
    approvalStage: { type: String, enum: APPROVAL_STAGES, default: "MANAGER" },
    managerReviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    managerReviewedAt: Date,
    managerRemarks: { type: String, trim: true, maxlength: 500 },
    appliedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    remarks: { type: String, trim: true, maxlength: 500 },
    reviewedAt: Date,
  },
  { timestamps: true }
);

LeaveSchema.index({ employee: 1, startDate: -1 });
LeaveSchema.index({ status: 1, createdAt: -1 });
LeaveSchema.index({ status: 1, approvalStage: 1 });

const Leave: Model<ILeave> = mongoose.models.Leave || mongoose.model<ILeave>("Leave", LeaveSchema);

export default Leave;