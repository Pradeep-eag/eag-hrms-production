import mongoose, { Schema, Document, Model } from "mongoose";
import { GENDERS, type LeaveRules } from "@/lib/leave-policy";

// Configurable leave types (spec section 9), managed by HR. The rule fields
// carry the company leave policy; see lib/leave-policy.ts for what each means.
export interface ILeaveType extends Document, LeaveRules {
  name: string;
  annualQuota: number; // days per calendar year (working days, or calendar days if countCalendarDays)
  description?: string;
  isActive: boolean;
}

const LeaveTypeSchema = new Schema<ILeaveType>(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 50 },
    annualQuota: { type: Number, required: true, min: 0, max: 365 },
    description: { type: String, trim: true, maxlength: 300 },
    isPaid: { type: Boolean, default: true },
    proRata: { type: Boolean, default: false },
    carryForwardMax: { type: Number, default: 0, min: 0, max: 365 },
    countCalendarDays: { type: Boolean, default: false },
    eligibleGender: { type: String, enum: ["", ...GENDERS], default: "" },
    minServiceDays: { type: Number, default: 0, min: 0 },
    maxOccasions: { type: Number, default: 0, min: 0 },
    occasionGroup: { type: String, trim: true, maxlength: 50, default: "" },
    minNoticeDays: { type: Number, default: 0, min: 0 },
    certificateAfterDays: { type: Number, default: 0, min: 0 },
    lastResort: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const LeaveType: Model<ILeaveType> =
  mongoose.models.LeaveType || mongoose.model<ILeaveType>("LeaveType", LeaveTypeSchema);

export default LeaveType;
