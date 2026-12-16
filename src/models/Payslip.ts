import mongoose, { Schema, Document, Model } from "mongoose";
import { PAYSLIP_STATUSES, type PayslipStatus, type SalaryLine } from "@/lib/payroll";

// One employee's pay for one month (spec section 11). The figures and the
// employee details are copied in when the payslip is generated, so a later
// salary or designation change never alters a past payslip.
export interface IPayslip extends Document {
  employee: mongoose.Types.ObjectId;
  month: string; // "YYYY-MM"
  salaryStructure: mongoose.Types.ObjectId;
  employeeCode: string;
  employeeName: string;
  designation?: string;
  department?: string;
  basic: number;
  allowances: SalaryLine[];
  deductions: SalaryLine[];
  gross: number;
  workingDays: number;
  paidDays: number;
  lopDays: number;
  lopDeduction: number;
  totalDeductions: number;
  net: number;
  paymentMode: string;
  bankName?: string;
  accountLast4?: string;
  status: PayslipStatus;
  generatedBy: mongoose.Types.ObjectId;
  publishedBy?: mongoose.Types.ObjectId;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const LineSchema = new Schema<SalaryLine>(
  { name: { type: String, required: true }, amount: { type: Number, required: true } },
  { _id: false }
);

const PayslipSchema = new Schema<IPayslip>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    month: { type: String, required: true },
    salaryStructure: { type: Schema.Types.ObjectId, ref: "SalaryStructure", required: true },
    employeeCode: { type: String, required: true },
    employeeName: { type: String, required: true },
    designation: String,
    department: String,
    basic: { type: Number, required: true },
    allowances: { type: [LineSchema], default: [] },
    deductions: { type: [LineSchema], default: [] },
    gross: { type: Number, required: true },
    workingDays: { type: Number, required: true },
    paidDays: { type: Number, required: true },
    lopDays: { type: Number, required: true },
    lopDeduction: { type: Number, required: true },
    totalDeductions: { type: Number, required: true },
    net: { type: Number, required: true },
    paymentMode: { type: String, required: true },
    bankName: String,
    accountLast4: String,
    status: { type: String, enum: PAYSLIP_STATUSES, default: "Draft" },
    generatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    publishedBy: { type: Schema.Types.ObjectId, ref: "User" },
    publishedAt: Date,
  },
  { timestamps: true }
);

PayslipSchema.index({ employee: 1, month: 1 }, { unique: true });
PayslipSchema.index({ month: 1, status: 1 });

const Payslip: Model<IPayslip> =
  mongoose.models.Payslip || mongoose.model<IPayslip>("Payslip", PayslipSchema);

export default Payslip;
