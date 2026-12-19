import { NextResponse } from "next/server";
import { authorize } from "@/lib/session";
import { renewSuperAdminSession } from "@/lib/super-admin-session";

// POST /api/auth/super-admin-heartbeat
// Renews only the currently authenticated Super Admin session.
export async function POST() {
  const auth = await authorize();

  if (!auth.ok) return auth.response;

  if (auth.user.role !== "SUPER_ADMIN" || !auth.user.sessionId) {
    return NextResponse.json(
      { success: false, message: "Invalid Super Admin session" },
      { status: 401 }
    );
  }

  const renewed = await renewSuperAdminSession(
    auth.user.id,
    auth.user.sessionId
  );

  if (!renewed) {
    return NextResponse.json(
      { success: false, message: "Your session has expired. Please log in again." },
      { status: 401 }
    );
  }

  return NextResponse.json({
    success: true,
    message: "Session renewed",
  });
}
