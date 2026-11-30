import mongoose, { Schema, Document, Model } from "mongoose";
import type { Role } from "@/lib/permissions";

export type EmployeeDetailsRequestStatus =
  | "Pending"
  | "Approved"
  | "Rejected";

export interface IEmployeeDetailsChangeRequest extends Document {
  employee: mongoose.Types.ObjectId;
  requestedChanges: Record<string, unknown>;
  previousValues: Record<string, unknown>;
  requestedBy: mongoose.Types.ObjectId;
  submittedByRole: Role;

  originalWorkbookFileId: mongoose.Types.ObjectId;
  originalFileName: string;
  originalFileSize: number;
  originalContentType: string;
  originalFileSha256: string;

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
      originalWorkbookFileId: {
        type: Schema.Types.ObjectId,
        required: true,
      },
      originalFileName: {
        type: String,
        required: true,
        trim: true,
      },
      originalFileSize: {
        type: Number,
        required: true,
        min: 1,
      },
      originalContentType: {
        type: String,
        required: true,
      },
      originalFileSha256: {
        type: String,
        required: true,
        match: /^[a-f0-9]{64}$/i,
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
