import mongoose, { Schema, Document, Model } from "mongoose";

export const DAILY_GOAL_STATUSES = ["In Progress", "Completed"] as const;
export type DailyGoalStatus = (typeof DAILY_GOAL_STATUSES)[number];

export interface IDailyGoal extends Document {
  employee: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD in IST
  status: DailyGoalStatus;
  completedAt?: Date;
  // Feedback from the employee's manager (spec 2.3: managers provide performance feedback)
  managerRemark?: string;
  remarkBy?: mongoose.Types.ObjectId;
  remarkAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DailyGoalSchema = new Schema<IDailyGoal>(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    date: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: DAILY_GOAL_STATUSES,
      default: "In Progress",
    },
    completedAt: Date,
    managerRemark: { type: String, trim: true, maxlength: 500 },
    remarkBy: { type: Schema.Types.ObjectId, ref: "User" },
    remarkAt: Date,
  },
  { timestamps: true }
);

DailyGoalSchema.index({ employee: 1, date: -1, createdAt: -1 });
DailyGoalSchema.index({ employee: 1, status: 1 });

const DailyGoal: Model<IDailyGoal> =
  mongoose.models.DailyGoal ||
  mongoose.model<IDailyGoal>("DailyGoal", DailyGoalSchema);

export default DailyGoal;