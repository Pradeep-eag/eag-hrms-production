import mongoose, { Schema, Document, Model } from "mongoose";
import { ATTENDANCE_STATUSES, type AttendanceStatus } from "@/lib/attendance";

// One record per employee per day (spec section 8).
// A day with no record counts as no attendance; HR can mark it Absent.
export interface IAttendance extends Document {
  employee: mongoose.Types.ObjectId;
  date: string; // "YYYY-MM-DD" in IST
  checkIn?: Date;
  checkOut?: Date;
  status: AttendanceStatus;
  correctedBy?: mongoose.Types.ObjectId; // set when HR edits or a correction is approved
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSchema = new Schema<IAttendance>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    date: { type: String, required: true },
    checkIn: Date,
    checkOut: Date,
    status: { type: String, enum: ATTENDANCE_STATUSES, default: "Present" },
    correctedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

// Also makes check-in safe against double clicks: a second insert for the same day fails
AttendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
AttendanceSchema.index({ date: -1 });

const Attendance: Model<IAttendance> =
  mongoose.models.Attendance || mongoose.model<IAttendance>("Attendance", AttendanceSchema);

export default Attendance;
