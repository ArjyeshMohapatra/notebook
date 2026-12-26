import { NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/libs/db";
import { notebooks, notes } from "@/libs/schema";
import { getSession } from "@/libs/session";
import { createNoteSchema } from "@/libs/validators/notes";
import { serializeNote } from "@/libs/serializers";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const notebookId = searchParams.get("notebookId");

  const conditions = notebookId
    ? and(eq(notes.userId, session.userId), eq(notes.notebookId, notebookId), isNull(notes.deletedAt))
    : and(eq(notes.userId, session.userId), isNull(notes.deletedAt));

  const rows = await db
    .select()
    .from(notes)
    .where(conditions)
    .orderBy(desc(notes.isPinned), desc(notes.updatedAt));

  return NextResponse.json({ notes: rows.map(serializeNote) });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = createNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Ensure the target notebook belongs to this user
  if (parsed.data.notebookId) {
    const [nb] = await db
      .select({ id: notebooks.id })
      .from(notebooks)
      .where(
        and(
          eq(notebooks.id, parsed.data.notebookId),
          eq(notebooks.userId, session.userId)
        )
      )
      .limit(1);

    if (!nb) {
      return NextResponse.json({ error: "Notebook not found" }, { status: 404 });
    }
  }

  const [created] = await db
    .insert(notes)
    .values({
      userId: session.userId,
      notebookId: parsed.data.notebookId ?? null,
      titleCiphertext: Buffer.from(parsed.data.titleCiphertext, "base64"),
      titleNonce: Buffer.from(parsed.data.titleNonce, "base64"),
      isFavorite: parsed.data.isFavorite ?? false,
      isPinned: parsed.data.isPinned ?? false,
      isArchived: parsed.data.isArchived ?? false,
      position: parsed.data.position ?? 0,
      encryptionVersion: parsed.data.encryptionVersion ?? 1,
    })
    .returning();

  return NextResponse.json({ note: serializeNote(created) }, { status: 201 });
}
