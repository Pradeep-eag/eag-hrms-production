import mongoose, { Schema, Document, Model } from "mongoose";
import { PAYMENT_MODES, type PaymentMode, type SalaryLine } from "@/lib/payroll";

// An employee's salary from a date onwards (spec section 11). A change of
// salary is a new record, never an edit, so the history is kept.
export interface ISalaryStructure extends Document {
  employee: mongoose.Types.ObjectId;
  effectiveFrom: string; // "YYYY-MM-DD"
  basic: number;
  allowances: SalaryLine[];
  deductions: SalaryLine[];
  paymentMode: PaymentMode;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const LineSchema = new Schema<SalaryLine>(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const SalaryStructureSchema = new Schema<ISalaryStructure>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    effectiveFrom: { type: String, required: true },
    basic: { type: Number, required: true, min: 0 },
    allowances: { type: [LineSchema], default: [] },
    deductions: { type: [LineSchema], default: [] },
    paymentMode: { type: String, enum: PAYMENT_MODES, default: "Bank Transfer" },
    bankName: { type: String, trim: true, maxlength: 100 },
    accountNumber: { type: String, trim: true, maxlength: 18 },
    ifsc: { type: String, trim: true, uppercase: true, maxlength: 11 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

SalaryStructureSchema.index({ employee: 1, effectiveFrom: -1 }, { unique: true });

const SalaryStructure: Model<ISalaryStructure> =
  mongoose.models.SalaryStructure ||
  mongoose.model<ISalaryStructure>("SalaryStructure", SalaryStructureSchema);

export default SalaryStructure;
