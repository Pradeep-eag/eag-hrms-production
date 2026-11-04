import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, verifyToken } from "@/lib/auth";

// Page-level protection (Next.js 16 "proxy", formerly middleware).
// This is only the first line: every API route also checks the session and
// permissions itself, because the spec requires backend authorization.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = verifyToken(request.cookies.get(AUTH_COOKIE)?.value);

  // Not logged in → send to the login page
  if (pathname.startsWith("/dashboard") && !session) {
    const loginUrl = new URL("/", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // The dashboard layout sends users here when their token is valid but their
  // account is inactive or gone. Clear the cookie so they can log in again
  // (otherwise the redirect below would loop back to /dashboard).
  if (pathname === "/" && request.nextUrl.searchParams.get("session") === "expired") {
    const response = NextResponse.next();
    response.cookies.delete(AUTH_COOKIE);
    return response;
  }

  // Already logged in → skip the login page
  if (pathname === "/" && session) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/dashboard/:path*"],
};
