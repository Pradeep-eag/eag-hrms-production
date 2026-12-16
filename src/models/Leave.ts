import mongoose, { Schema, Document, Model } from "mongoose";
import { LEAVE_STATUSES, type LeaveStatus } from "@/lib/leave";

// A leave application (spec section 9)
export interface ILeave extends Document {
  employee: mongoose.Types.ObjectId;
  leaveType: mongoose.Types.ObjectId;
  startDate: string; // "YYYY-MM-DD"
  endDate: string;
  days: number; // working days, fixed when applying
  reason: string;
  status: LeaveStatus;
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
    appliedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    remarks: { type: String, trim: true, maxlength: 500 },
    reviewedAt: Date,
  },
  { timestamps: true }
);

LeaveSchema.index({ employee: 1, startDate: -1 });
LeaveSchema.index({ status: 1, createdAt: -1 });

const Leave: Model<ILeave> = mongoose.models.Leave || mongoose.model<ILeave>("Leave", LeaveSchema);

export default Leave;
