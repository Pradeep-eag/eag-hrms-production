import Counter from "@/models/Counter";
import Employee from "@/models/Employee";

const COUNTER_KEY = "employeeId";
const PREFIX = "EMP";

// Returns the next employee ID (EMP0001, EMP0002, ...).
export async function nextEmployeeId(): Promise<string> {
  const exists = await Counter.exists({ _id: COUNTER_KEY });

  if (!exists) {
    // First run: start after the highest ID already in the database, so
    // employees created before the counter existed never get a duplicate.
    const last = await Employee.findOne({ employeeId: /^EMP\d+$/ })
      .sort({ employeeId: -1 })
      .select("employeeId")
      .lean();

    const start = last ? Number(last.employeeId.slice(PREFIX.length)) : 0;

    await Counter.updateOne(
      { _id: COUNTER_KEY },
      { $setOnInsert: { seq: start } },
      { upsert: true }
    );
  }

  const counter = await Counter.findOneAndUpdate(
    { _id: COUNTER_KEY },
    { $inc: { seq: 1 } },
    { returnDocument: "after" }
  ).lean();

  return `${PREFIX}${String(counter!.seq).padStart(4, "0")}`;
}
