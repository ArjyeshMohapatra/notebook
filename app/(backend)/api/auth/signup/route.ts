import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { db } from "@/libs/db";
import { users, userEncryptionKeys } from "@/libs/schema";
import { signupSchema } from "@/libs/validators/auth";
import { hashPassword } from "@/libs/auth";
import { createSession } from "@/libs/session";


export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { username, email, password, kdfSalt, kdfParameters, wrappedMasterKey, wrapNonce } = parsed.data;

    // Check for existing user
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.email, email), eq(users.username, username)))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Username or email already exists" },
        { status: 409 }
      );
    }

    // Hash password for server-side login verification
    const passwordHash = await hashPassword(password);

    // Insert user + encryption keys atomically
    const createdUser = await db.transaction(async (tx) => {
      const [newUser] = await tx
        .insert(users)
        .values({ username, email, passwordHash })
        .returning({ id: users.id, username: users.username, email: users.email });

        await tx.insert(userEncryptionKeys).values({
            userId: newUser.id,
            kdfSalt: Buffer.from(kdfSalt, "base64"),
            kdfParameters,
            wrappedMasterKey: Buffer.from(wrappedMasterKey, "base64"),
            wrapNonce: Buffer.from(wrapNonce, "base64"),
            });
    
      return newUser;
    });

    const forwardedFor = req.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || undefined;
    const deviceName = req.headers.get("user-agent")?.slice(0, 255) ?? undefined;
    await createSession(createdUser.id, deviceName, ipAddress);

    return NextResponse.json({ status: true, user: createdUser }, { status: 201 });
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
