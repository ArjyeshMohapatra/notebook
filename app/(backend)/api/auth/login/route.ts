import { NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { db } from "@/libs/db";
import { users, userEncryptionKeys } from "@/libs/schema";
import { loginSchema } from "@/libs/validators/auth";
import { verifyPassword } from "@/libs/auth";
import { createSession } from "@/libs/session";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { username, email, password } = parsed.data;

    // Find user by email and username
    const [user] = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(and(eq(users.email, email),(eq(users.username, username))))
      .limit(1);

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // Verify password with Argon2id
    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // Fetch wrapped key metadata for client-side unwrapping
    const [keyRow] = await db
      .select({
        kdfSalt: userEncryptionKeys.kdfSalt,
        kdfParameters: userEncryptionKeys.kdfParameters,
        wrappedMasterKey: userEncryptionKeys.wrappedMasterKey,
        wrapNonce: userEncryptionKeys.wrapNonce,
      })
      .from(userEncryptionKeys)
      .where(eq(userEncryptionKeys.userId, user.id))
      .limit(1);

    if (!keyRow) {
      return NextResponse.json(
        { error: "Encryption keys not found for user" },
        { status: 500 }
      );
    }

    // Create DB-backed session + set HttpOnly cookie
    const forwardedFor = req.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || undefined;
    const deviceName = req.headers.get("user-agent")?.slice(0, 255) ?? undefined;
    await createSession(user.id, deviceName, ipAddress);

    return NextResponse.json({
      status: true,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
      },
      encryption: {
        kdfSalt: keyRow.kdfSalt.toString("base64"),
        kdfParameters: keyRow.kdfParameters,
        wrappedMasterKey: keyRow.wrappedMasterKey.toString("base64"),
        wrapNonce: keyRow.wrapNonce.toString("base64"),
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
