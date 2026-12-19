import { randomUUID } from "node:crypto";
import SuperAdminSession from "@/models/SuperAdminSession";

export const SUPER_ADMIN_SESSION_LEASE_MS = 5 * 60 * 1000;

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

// Atomically acquire a session for one Super Admin account.
// Returns null if another unexpired session already owns the account.
export async function acquireSuperAdminSession(
  userId: string
): Promise<{ sessionId: string; expiresAt: Date } | null> {
  // Ensure the unique userId index exists before relying on it for concurrency.
  await SuperAdminSession.init();

  const now = new Date();
  const sessionId = randomUUID();
  const expiresAt = new Date(now.getTime() + SUPER_ADMIN_SESSION_LEASE_MS);

  try {
    const session = await SuperAdminSession.findOneAndUpdate(
      {
        userId,
        expiresAt: { $lte: now },
      },
      {
        $set: {
          sessionId,
          expiresAt,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    ).lean();

    if (!session) return null;

    return { sessionId, expiresAt };
  } catch (error) {
    // An existing unexpired session causes the upsert to hit the unique
    // userId index. Treat that duplicate as an occupied account.
    if (isDuplicateKeyError(error)) return null;
    throw error;
  }
}

// Validate that this exact session still owns the account.
export async function isSuperAdminSessionValid(
  userId: string,
  sessionId: string
): Promise<boolean> {
  const session = await SuperAdminSession.exists({
    userId,
    sessionId,
    expiresAt: { $gt: new Date() },
  });

  return Boolean(session);
}

// Renew only the caller's current, unexpired session.
export async function renewSuperAdminSession(
  userId: string,
  sessionId: string
): Promise<boolean> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SUPER_ADMIN_SESSION_LEASE_MS);

  const result = await SuperAdminSession.updateOne(
    {
      userId,
      sessionId,
      expiresAt: { $gt: now },
    },
    {
      $set: { expiresAt },
    }
  );

  return result.modifiedCount === 1;
}

// Release only the session identified by this JWT.
// An old browser cannot release a newer browser's session.
export async function releaseSuperAdminSession(
  userId: string,
  sessionId: string
): Promise<boolean> {
  const result = await SuperAdminSession.deleteOne({
    userId,
    sessionId,
  });

  return result.deletedCount === 1;
}
