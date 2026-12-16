import { NextResponse } from "next/server";
import { authorize } from "@/lib/session";

// Returns the logged-in user and their permissions
export async function GET() {
  const auth = await authorize();
  if (!auth.ok) return auth.response;

  return NextResponse.json({ success: true, user: auth.user });
}
