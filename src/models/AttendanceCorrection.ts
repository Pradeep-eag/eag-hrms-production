import mongoose, { Schema, Document, Model } from "mongoose";
import {
  ATTENDANCE_STATUSES,
  CORRECTION_STATUSES,
  type AttendanceStatus,
  type CorrectionStatus,
} from "@/lib/attendance";

// A request to change one day's attendance (spec section 8). Every change goes
// through one of these: raised by the employee for themselves, or by HR for
// an employee, and applied only when someone else approves it.
export interface IAttendanceCorrection extends Document {
  employee: mongoose.Types.ObjectId;
  date: string; // "YYYY-MM-DD" in IST
  requestedStatus: AttendanceStatus;
  checkIn?: Date; // only for Present
  checkOut?: Date;
  reason: string;
  status: CorrectionStatus;
  requestedBy: mongoose.Types.ObjectId;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewRemarks?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceCorrectionSchema = new Schema<IAttendanceCorrection>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    date: { type: String, required: true },
    requestedStatus: { type: String, enum: ATTENDANCE_STATUSES, default: "Present" },
    checkIn: Date,
    checkOut: Date,
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: CORRECTION_STATUSES, default: "Pending" },
    requestedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewRemarks: { type: String, trim: true, maxlength: 500 },
    reviewedAt: Date,
  },
  { timestamps: true }
);

AttendanceCorrectionSchema.index({ status: 1, createdAt: -1 });
AttendanceCorrectionSchema.index({ employee: 1, createdAt: -1 });

const AttendanceCorrection: Model<IAttendanceCorrection> =
  mongoose.models.AttendanceCorrection ||
  mongoose.model<IAttendanceCorrection>("AttendanceCorrection", AttendanceCorrectionSchema);

export default AttendanceCorrection;
