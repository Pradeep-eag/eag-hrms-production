import mongoose from "mongoose";
import dotenv from "dotenv";
import Employee from "../src/models/Employee";
import Leave from "../src/models/Leave";
import User from "../src/models/User";
import { ROLES, hasPermission } from "../src/lib/permissions";

dotenv.config({ path: ".env.local" });

// One-time step for the two-step leave approval (manager first, then HR / Super Admin).
//
// Leave that was Pending before the change has no approval stage. This gives each
// one its stage: "MANAGER" when the employee's reporting manager has an active login
// that can approve leave, otherwise "HR" (so it never waits for someone who cannot act).
// Safe to run again: only Pending leave without a stage is touched.
//
// Check first, without saving:  npm run migrate-leave-stage
// Save the changes:             npm run migrate-leave-stage -- --apply

const REVIEWER_ROLES = ROLES.filter((r) => hasPermission(r, "leave.review"));

async function main() {
  const apply = process.argv.includes("--apply");
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set in .env.local");

  await mongoose.connect(uri);

  const pending = await Leave.collection
    .find({ status: "Pending", approvalStage: { $exists: false } })
    .project({ employee: 1 })
    .toArray();

  const approvers = new Set(
    (await User.find({ isActive: true, role: { $in: REVIEWER_ROLES }, employeeId: { $exists: true } }).select("employeeId").lean())
      .map((u) => String(u.employeeId))
  );

  let toManager = 0;
  let toHr = 0;

  for (const leave of pending) {
    const employee = await Employee.findById(leave.employee).select("reportingManager").lean();
    const manager = employee?.reportingManager ? String(employee.reportingManager) : "";
    const stage = manager && manager !== String(leave.employee) && approvers.has(manager) ? "MANAGER" : "HR";

    if (stage === "MANAGER") toManager++;
    else toHr++;

    if (apply) await Leave.collection.updateOne({ _id: leave._id }, { $set: { approvalStage: stage } });
  }

  console.log(`${pending.length} pending leave request(s) without a stage.`);
  console.log(`  waiting for the reporting manager: ${toManager}`);
  console.log(`  no manager who can approve, going to HR / Super Admin: ${toHr}`);
  console.log(apply ? "Saved." : "Nothing saved. Run again with  -- --apply  to save.");

  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});