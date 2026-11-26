
import mongoose, { Schema, Document, Model } from "mongoose";
import type { Role } from "@/lib/permissions";

export type EmployeeDetailsRequestStatus =
  | "Pending"
  | "Approved"
  | "Rejected";

export interface IEmployeeDetailsChangeRequest extends Document {
  employee: mongoose.Types.ObjectId;

  // Proposed values, keyed by the internal employee field names.
  requestedChanges: Record<string, unknown>;

  // Values at submission time, used to detect conflicting updates.
  previousValues: Record<string, unknown>;

  requestedBy: mongoose.Types.ObjectId;
  submittedByRole: Role;

  status: EmployeeDetailsRequestStatus;

  reviewedBy?: mongoose.Types.ObjectId;
  reviewRemarks?: string;
  reviewedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

const EmployeeDetailsChangeRequestSchema =
  new Schema<IEmployeeDetailsChangeRequest>(
    {
      employee: {
        type: Schema.Types.ObjectId,
        ref: "Employee",
        required: true,
      },

      requestedChanges: {
        type: Schema.Types.Mixed,
        required: true,
      },

      previousValues: {
        type: Schema.Types.Mixed,
        required: true,
      },

      requestedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },

      submittedByRole: {
        type: String,
        enum: ["SUPER_ADMIN", "HR", "MANAGER", "TEAM_MANAGER", "EMPLOYEE"],
        required: true,
      },

      status: {
        type: String,
        enum: ["Pending", "Approved", "Rejected"],
        default: "Pending",
        required: true,
      },

      reviewedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
      },

      reviewRemarks: {
        type: String,
        trim: true,
        maxlength: 1000,
      },

      reviewedAt: Date,
    },
    { timestamps: true }
  );

EmployeeDetailsChangeRequestSchema.index({
  status: 1,
  createdAt: -1,
});

EmployeeDetailsChangeRequestSchema.index({
  employee: 1,
  createdAt: -1,
});

EmployeeDetailsChangeRequestSchema.index({
  requestedBy: 1,
  createdAt: -1,
});

const EmployeeDetailsChangeRequest: Model<IEmployeeDetailsChangeRequest> =
  mongoose.models.EmployeeDetailsChangeRequest ||
  mongoose.model<IEmployeeDetailsChangeRequest>(
    "EmployeeDetailsChangeRequest",
    EmployeeDetailsChangeRequestSchema
  );

export default EmployeeDetailsChangeRequest;
