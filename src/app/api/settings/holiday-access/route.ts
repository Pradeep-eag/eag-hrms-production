import { NextResponse } from "next/server";
import { authorize } from "@/lib/session";
import { jsonError, readJson } from "@/lib/api";
import { validateHolidayAccess } from "@/lib/role-access";
import { getHolidayAccess, saveHolidayAccess } from "@/lib/settings-store";

// Whether Managers and Team Managers may add, edit, delete and upload
// holidays (Super Admin only). HR and Super Admin always can.
//   GET → { access: { MANAGER: true, TEAM_MANAGER: false } }
//   PUT { MANAGER, TEAM_MANAGER } → saves; takes effect on their next request
export async function GET() {
  const auth = await authorize(["settings.manage"]);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ success: true, access: await getHolidayAccess() });
  } catch (error) {
    console.error("Get holiday access error:", error);
    return jsonError("Failed to load the setting", 500);
  }
}

export async function PUT(request: Request) {
  const auth = await authorize(["settings.manage"]);
  if (!auth.ok) return auth.response;
  try {
    const { data, error } = validateHolidayAccess(await readJson(request));
    if (error || !data) return jsonError(error ?? "Invalid input", 400);
    await saveHolidayAccess(data, auth.user.id);
    return NextResponse.json({ success: true, message: "Holiday access updated", access: data });
  } catch (error) {
    console.error("Save holiday access error:", error);
    return jsonError("Failed to save the setting", 500);
  }
}
