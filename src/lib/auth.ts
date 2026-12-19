import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { isRole, type Role } from "@/lib/permissions";

// Read when needed, not at import time, so `npm run build` works without secrets
function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Please define JWT_SECRET in .env.local (see .env.example)");
  return secret;
}

export const AUTH_COOKIE = "auth_token";
export const AUTH_MAX_AGE_SECONDS = 60 * 60 * 24; // 1 day

export type TokenPayload = {
  userId: string;
  role: Role;
  tokenVersion: number;
  sessionId?: string;
};

// Hash a password before storing it in MongoDB
export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

// Compare a login password with the stored hash
export async function comparePassword(password: string, hashedPassword: string) {
  return bcrypt.compare(password, hashedPassword);
}

// Create a JWT token
export function createToken(payload: TokenPayload) {
  return jwt.sign(payload, jwtSecret(), {
    expiresIn: AUTH_MAX_AGE_SECONDS,
  });
}

// Verify a JWT token. Returns null when the token is missing, expired, tampered
// with, or does not have the expected shape.
export function verifyToken(token: string | undefined): TokenPayload | null {
  if (!token) return null;
  // Outside the try: a missing secret must fail loudly, not look like a bad token
  const secret = jwtSecret();

  try {
    const decoded = jwt.verify(token, secret);

    if (
      typeof decoded === "object" &&
      decoded !== null &&
      typeof decoded.userId === "string" &&
      isRole(decoded.role) &&
      typeof decoded.tokenVersion === "number" &&
      (decoded.sessionId === undefined || typeof decoded.sessionId === "string")
    ) {
      return {
        userId: decoded.userId,
        role: decoded.role,
        tokenVersion: decoded.tokenVersion,
        ...(typeof decoded.sessionId === "string"
          ? { sessionId: decoded.sessionId }
          : {}),
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function authCookieOptions(maxAge = AUTH_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}
