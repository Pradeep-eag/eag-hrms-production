import mongoose, { Schema, Document, Model } from "mongoose";

// Configurable leave types (spec section 9), managed by HR
export interface ILeaveType extends Document {
  name: string;
  annualQuota: number; // working days per calendar year
  description?: string;
  isPaid: boolean; // unpaid leave days are loss of pay in payroll
  isActive: boolean;
}

const LeaveTypeSchema = new Schema<ILeaveType>(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 50 },
    annualQuota: { type: Number, required: true, min: 0, max: 365 },
    description: { type: String, trim: true, maxlength: 300 },
    isPaid: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const LeaveType: Model<ILeaveType> =
  mongoose.models.LeaveType || mongoose.model<ILeaveType>("LeaveType", LeaveTypeSchema);

export default LeaveType;
