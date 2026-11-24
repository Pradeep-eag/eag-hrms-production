// Reads and saves Super Admin settings (server only).
import { connectDB } from "@/lib/db";
import { DEFAULT_HOLIDAY_ACCESS, HOLIDAY_ACCESS_KEY, readHolidayAccess, type HolidayAccess } from "@/lib/role-access";
import Setting from "@/models/Setting";

export async function getHolidayAccess(): Promise<HolidayAccess> {
  await connectDB();
  const doc = await Setting.findById(HOLIDAY_ACCESS_KEY).lean();
  return doc ? readHolidayAccess(doc.value) : { ...DEFAULT_HOLIDAY_ACCESS };
}

export async function saveHolidayAccess(access: HolidayAccess, userId: string) {
  await connectDB();
  await Setting.updateOne(
    { _id: HOLIDAY_ACCESS_KEY },
    { $set: { value: access, updatedBy: userId } },
    { upsert: true }
  );
}
