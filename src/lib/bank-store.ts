import mongoose from "mongoose";
import type { BankInput } from "@/lib/bank";
import type { SessionUser } from "@/lib/session";
import BankAccount from "@/models/BankAccount";

// Who may see or change an employee's bank details: HR / Super Admin for
// everyone, and each employee for themselves. Managers never.
export function canAccessBank(user: SessionUser, employeeId: string) {
  return (
    user.permissions.includes("bank.manage") ||
    (user.permissions.includes("bank.self") && user.employeeId === employeeId)
  );
}

// HR's changes to someone else count as checked; any change to your own
// account (including HR's own) waits for another HR user to verify it.
export function isVerifiedOnSave(user: SessionUser, employeeId: string) {
  return user.permissions.includes("bank.manage") && user.employeeId !== employeeId;
}

const same = (a: Partial<BankInput> | null, b: BankInput) =>
  !!a &&
  a.accountHolderName === b.accountHolderName &&
  a.bankName === b.bankName &&
  a.accountNumber === b.accountNumber &&
  a.ifsc === b.ifsc &&
  (a.branch ?? "") === b.branch &&
  a.accountType === b.accountType;

// Creates or replaces an employee's bank details. A replaced account number is
// kept in the history (last 4 digits only). Returns "unchanged" when nothing differs.
//
// An optional session allows bulk imports to save bank changes atomically
// with the other employee updates.
export async function saveBank(
  user: SessionUser,
  employeeId: string,
  data: BankInput,
  session?: mongoose.ClientSession,
  options: { requireExisting?: boolean } = {}
) {
  const lookup = BankAccount.findOne({ employee: employeeId });

  if (session) lookup.session(session);

  const current = await lookup.lean();

  if (options.requireExisting && !current) {
    throw new Error("The existing bank account no longer exists. No bank record was created.");
  }

  if (same(current, data)) {
    return { result: "unchanged" as const, bank: current };
  }

  const verified = isVerifiedOnSave(user, employeeId);
  const userId = new mongoose.Types.ObjectId(user.id);

  const update: Record<string, unknown> = {
    $set: {
      ...data,
      status: verified ? "Verified" : "Pending",
      updatedBy: userId,
      ...(verified ? { verifiedBy: userId, verifiedAt: new Date() } : {}),
    },
    ...(verified ? {} : { $unset: { verifiedBy: 1, verifiedAt: 1 } }),
  };

  if (current && current.accountNumber !== data.accountNumber) {
    update.$push = {
      history: {
        $each: [
          {
            bankName: current.bankName,
            ifsc: current.ifsc,
            accountLast4: current.accountNumber.slice(-4),
            changedBy: userId,
            changedAt: new Date(),
          },
        ],
        $slice: -20,
      },
    };
  }

  const bank = await BankAccount.findOneAndUpdate(
    { employee: employeeId },
    update,
    {
      upsert: !options.requireExisting,
      returnDocument: "after",
      runValidators: true,
      ...(session ? { session } : {}),
    }
  ).lean();

  if (options.requireExisting && !bank) {
    throw new Error("The existing bank account could not be updated. No bank record was created.");
  }

  return {
    result: current ? ("updated" as const) : ("created" as const),
    bank,
  };
}
