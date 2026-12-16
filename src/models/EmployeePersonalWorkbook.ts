import mongoose, { Schema, Document, Model } from "mongoose";

export interface IEmployeePersonalWorkbook extends Document {
  employee: mongoose.Types.ObjectId;
  fileId: mongoose.Types.ObjectId;
  originalFileName: string;
  contentType: string;
  size: number;
  sha256: string;
  updatedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const EmployeePersonalWorkbookSchema =
  new Schema<IEmployeePersonalWorkbook>(
    {
      employee: {
        type: Schema.Types.ObjectId,
        ref: "Employee",
        required: true,
        unique: true,
      },
      fileId: {
        type: Schema.Types.ObjectId,
        required: true,
      },
      originalFileName: {
        type: String,
        required: true,
        trim: true,
      },
      contentType: {
        type: String,
        required: true,
      },
      size: {
        type: Number,
        required: true,
        min: 1,
        max: 5 * 1024 * 1024,
      },
      sha256: {
        type: String,
        required: true,
        match: /^[a-f0-9]{64}$/i,
      },
      updatedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    },
    { timestamps: true }
  );

const EmployeePersonalWorkbook: Model<IEmployeePersonalWorkbook> =
  mongoose.models.EmployeePersonalWorkbook ||
  mongoose.model<IEmployeePersonalWorkbook>(
    "EmployeePersonalWorkbook",
    EmployeePersonalWorkbookSchema
  );

export default EmployeePersonalWorkbook;
