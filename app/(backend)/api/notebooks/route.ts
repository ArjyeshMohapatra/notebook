import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/libs/db";
import { notebooks } from "@/libs/schema";
import { getSession } from "@/libs/session";
import { createNotebookSchema } from "@/libs/validators/notes";
import { serializeNotebook } from "@/libs/serializers";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select()
    .from(notebooks)
    .where(eq(notebooks.userId, session.userId))
    .orderBy(asc(notebooks.position), asc(notebooks.createdAt));

  return NextResponse.json({ notebooks: rows.map(serializeNotebook) });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = createNotebookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (parsed.data.parentId) {
    const [parent] = await db
      .select({ id: notebooks.id })
      .from(notebooks)
      .where(
        and(
          eq(notebooks.id, parsed.data.parentId),
          eq(notebooks.userId, session.userId)
        )
      )
      .limit(1);

    if (!parent) {
      return NextResponse.json(
        { error: "Parent notebook not found" },
        { status: 404 }
      );
    }
  }

  const [created] = await db
    .insert(notebooks)
    .values({
      userId: session.userId,
      parentId: parsed.data.parentId ?? null,
      nameCiphertext: Buffer.from(parsed.data.nameCiphertext, "base64"),
      nameNonce: Buffer.from(parsed.data.nameNonce, "base64"),
      descriptionCiphertext: parsed.data.descriptionCiphertext
        ? Buffer.from(parsed.data.descriptionCiphertext, "base64")
        : null,
      descriptionNonce: parsed.data.descriptionNonce
        ? Buffer.from(parsed.data.descriptionNonce, "base64")
        : null,
      color: parsed.data.color ?? null,
      icon: parsed.data.icon ?? null,
      isPinned: parsed.data.isPinned ?? false,
      position: parsed.data.position ?? 0,
      encryptionVersion: parsed.data.encryptionVersion ?? 1,
    })
    .returning();

  return NextResponse.json({ notebook: serializeNotebook(created) }, { status: 201 });
}
