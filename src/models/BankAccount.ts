import mongoose, { Schema, Document, Model } from "mongoose";
import { ACCOUNT_TYPES, BANK_STATUSES, type AccountType, type BankStatus } from "@/lib/bank";

// An employee's salary bank account (one per employee). Kept apart from the
// employee record because it is more sensitive: only HR and the employee see it.
export interface IBankAccount extends Document {
  employee: mongoose.Types.ObjectId;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  branch?: string;
  accountType: AccountType;
  status: BankStatus; // Pending until HR checks it; HR's own entries are Verified
  updatedBy: mongoose.Types.ObjectId;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  // Earlier accounts, for an audit trail (only the last 4 digits are kept)
  history: { bankName: string; ifsc: string; accountLast4: string; changedBy: mongoose.Types.ObjectId; changedAt: Date }[];
  createdAt: Date;
  updatedAt: Date;
}

const BankAccountSchema = new Schema<IBankAccount>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, unique: true },
    accountHolderName: { type: String, required: true, trim: true, maxlength: 100 },
    bankName: { type: String, required: true, trim: true, maxlength: 100 },
    accountNumber: { type: String, required: true, trim: true, maxlength: 18 },
    ifsc: { type: String, required: true, trim: true, uppercase: true, maxlength: 11 },
    branch: { type: String, trim: true, maxlength: 100 },
    accountType: { type: String, enum: ACCOUNT_TYPES, default: "Savings" },
    status: { type: String, enum: BANK_STATUSES, default: "Pending" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
    verifiedAt: Date,
    history: {
      type: [
        new Schema(
          {
            bankName: String,
            ifsc: String,
            accountLast4: String,
            changedBy: { type: Schema.Types.ObjectId, ref: "User" },
            changedAt: Date,
          },
          { _id: false }
        ),
      ],
      default: [],
    },
  },
  { timestamps: true }
);

BankAccountSchema.index({ status: 1 });

const BankAccount: Model<IBankAccount> =
  mongoose.models.BankAccount || mongoose.model<IBankAccount>("BankAccount", BankAccountSchema);

export default BankAccount;
