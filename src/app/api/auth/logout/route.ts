import { NextResponse } from "next/server";
import { AUTH_COOKIE, authCookieOptions } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({
    success: true,
    message: "Logged out",
  });

  // Overwrite the cookie with an empty value that expires immediately
  response.cookies.set(AUTH_COOKIE, "", authCookieOptions(0));

  return response;
}
