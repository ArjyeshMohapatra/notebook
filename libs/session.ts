import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/libs/db";
import { users, userSessions } from "@/libs/schema";

const SESSION_COOKIE_NAME = "cryptnotes_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function hashSessionToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

export async function createSession(userId: string, deviceName?: string, ipAddress?: string) {
  const cookieStore = await cookies();
  const existingToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  const token = randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.transaction(async (tx) => {
    if (existingToken) {
      await tx
        .delete(userSessions)
        .where(eq(userSessions.sessionTokenHash, hashSessionToken(existingToken)));
    }

    await tx.insert(userSessions).values({
      userId,
      sessionTokenHash: tokenHash,
      deviceName: deviceName ?? null,
      lastActiveAt: new Date(),
      expiresAt,
      ipAddress: ipAddress ?? null,
    });
  });

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getSession(): 
Promise<{ sessionId: string; userId: string; username: string; email: string; } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const tokenHash = hashSessionToken(token);

  const [row] = await db
    .select({
      sessionId: userSessions.id,
      userId: users.id,
      username: users.username,
      email: users.email,
    })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(
      and(
        eq(userSessions.sessionTokenHash, tokenHash),
        gt(userSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function clearSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    await db
      .delete(userSessions)
      .where(eq(userSessions.sessionTokenHash, hashSessionToken(token)));
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
}
