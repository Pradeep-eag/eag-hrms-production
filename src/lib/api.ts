import mongoose from "mongoose";
import { NextResponse } from "next/server";

export function jsonError(
  message: string,
  status: number,
  errors?: Record<string, string>
) {
  return NextResponse.json(
    { success: false, message, ...(errors ? { errors } : {}) },
    { status }
  );
}

export function isValidObjectId(id: unknown): id is string {
  return typeof id === "string" && mongoose.isValidObjectId(id);
}

// MongoDB duplicate-key error (unique index violated)
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

// Escape user input before putting it inside a RegExp (prevents regex injection)
export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Reads a JSON body without throwing on invalid JSON
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
