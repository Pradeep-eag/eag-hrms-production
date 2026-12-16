import mongoose from "mongoose";
import dotenv from "dotenv";
import LeaveType from "../src/models/LeaveType";
import { DEFAULT_RULES, type LeaveRules } from "../src/lib/leave-policy";

dotenv.config({ path: ".env.local" });

// Sets the leave types to the EAG Leave Policy 2026. Safe to run again:
// types are matched by name and updated, never deleted (old applications keep
// pointing at them). Types the policy does not have are deactivated.
//
// Run with:  npm run apply-leave-policy

type PolicyType = Partial<LeaveRules> & { name: string; annualQuota: number; description: string };

const POLICY: PolicyType[] = [
  {
    name: "Earned Leave",
    annualQuota: 15,
    description: "Planned time off. Up to 10 unused days carry forward; encashed only on separation.",
    proRata: true,
    carryForwardMax: 10,
    minNoticeDays: 7,
  },
  {
    name: "Sick Leave",
    annualQuota: 12,
    // Anyone who is sick may apply, from their first day (no minimum service)
    description: "Recovering from illness. Available from the first day; certificate needed for more than 3 days.",
    proRata: true,
    minServiceDays: 0,
    certificateAfterDays: 3,
  },
  {
    name: "Maternity Leave",
    annualQuota: 182,
    description: "26 weeks including weekends and holidays, as per the Maternity Benefit Act. Paid, at most twice.",
    countCalendarDays: true,
    eligibleGender: "Female",
    minServiceDays: 80,
    maxOccasions: 2,
    occasionGroup: "Maternity",
  },
  {
    name: "Maternity Leave (Adoption)",
    annualQuota: 84,
    description: "12 weeks after the adoption process begins. Counts as one maternity leave.",
    countCalendarDays: true,
    eligibleGender: "Female",
    minServiceDays: 80,
    maxOccasions: 2,
    occasionGroup: "Maternity",
  },
  {
    name: "Paternity Leave",
    annualQuota: 3,
    description: "3 days at the time of childbirth, taken in one stretch. Twice in a career.",
    eligibleGender: "Male",
    maxOccasions: 2,
    occasionGroup: "Paternity",
  },
  {
    name: "Paternity Leave (Adoption)",
    annualQuota: 3,
    description: "3 days after the adoption process begins. Shares the paternity limit.",
    eligibleGender: "Male",
    maxOccasions: 2,
    occasionGroup: "Paternity",
  },
  {
    name: "Parental Leave (Single Father)",
    annualQuota: 21,
    description: "3 weeks for a single father as primary caregiver. Discuss with manager and HR first.",
    countCalendarDays: true,
    eligibleGender: "Male",
  },
  {
    name: "Bereavement Leave",
    annualQuota: 2,
    description: "Loss of parents, parents-in-law, spouse, siblings or children only.",
  },
  {
    name: "Loss of Pay",
    annualQuota: 22,
    description: "Unpaid, only when no other leave is available. At most one month, with management approval.",
    isPaid: false,
    lastResort: true,
  },
];

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not defined in .env.local");
  await mongoose.connect(process.env.MONGODB_URI);

  for (const type of POLICY) {
    const values = { ...DEFAULT_RULES, ...type, isActive: true };
    const existing = await LeaveType.findOne({ name: type.name });
    await LeaveType.updateOne({ name: type.name }, { $set: values }, { upsert: true, runValidators: true });
    console.log(`${existing ? "updated" : "created"}  ${type.name} (${type.annualQuota} days)`);
  }

  const retired = await LeaveType.updateMany(
    { name: { $nin: POLICY.map((t) => t.name) }, isActive: true },
    { $set: { isActive: false } }
  );
  console.log(`deactivated ${retired.modifiedCount} type(s) not in the policy (their past applications are kept)`);

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
