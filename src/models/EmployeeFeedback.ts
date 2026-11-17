
import mongoose, { Schema, Document, Model } from "mongoose";

export const EMPLOYEE_FEEDBACK_CATEGORIES = [
  "General",
  "Suggestion",
  "Concern",
] as const;

export type EmployeeFeedbackCategory =
  (typeof EMPLOYEE_FEEDBACK_CATEGORIES)[number];

export const EMPLOYEE_FEEDBACK_STATUSES = [
  "Pending",
  "Reviewed",
] as const;

export type EmployeeFeedbackStatus =
  (typeof EMPLOYEE_FEEDBACK_STATUSES)[number];

export interface IEmployeeFeedback extends Document {
  employee: mongoose.Types.ObjectId;
  submittedBy: mongoose.Types.ObjectId;
  category: EmployeeFeedbackCategory;
  message: string;
  hrReply?: string;
  repliedBy?: mongoose.Types.ObjectId;
  repliedAt?: Date;
  editedBy?: mongoose.Types.ObjectId;
  editedAt?: Date;
  status: EmployeeFeedbackStatus;
  createdAt: Date;
  updatedAt: Date;
}

const EmployeeFeedbackSchema = new Schema<IEmployeeFeedback>(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    submittedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    category: {
      type: String,
      enum: EMPLOYEE_FEEDBACK_CATEGORIES,
      default: "General",
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    hrReply: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    repliedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    repliedAt: {
      type: Date,
    },
    editedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    editedAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: EMPLOYEE_FEEDBACK_STATUSES,
      default: "Pending",
      required: true,
    },
  },
  { timestamps: true }
);

EmployeeFeedbackSchema.index({ employee: 1, createdAt: -1 });
EmployeeFeedbackSchema.index({ status: 1, createdAt: -1 });

const EmployeeFeedback: Model<IEmployeeFeedback> =
  mongoose.models.EmployeeFeedback ||
  mongoose.model<IEmployeeFeedback>(
    "EmployeeFeedback",
    EmployeeFeedbackSchema
  );

export default EmployeeFeedback;
