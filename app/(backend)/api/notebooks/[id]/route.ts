import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/libs/db";
import { notebooks } from "@/libs/schema";
import { getSession } from "@/libs/session";
import { updateNotebookSchema } from "@/libs/validators/notes";
import { serializeNotebook } from "@/libs/serializers";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();
  const parsed = updateNotebookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (parsed.data.parentId !== undefined && parsed.data.parentId !== null) {
    if (parsed.data.parentId === id) {
      return NextResponse.json(
        { error: "Notebook cannot be its own parent" },
        { status: 400 }
      );
    }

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

  const {
    nameCiphertext,
    nameNonce,
    descriptionCiphertext,
    descriptionNonce,
    ...rest
  } = parsed.data;

  const updateData: Record<string, unknown> = {
    ...rest,
    updatedAt: new Date(),
  };

  if (nameCiphertext !== undefined) {
    updateData.nameCiphertext = Buffer.from(nameCiphertext, "base64");
  }
  if (nameNonce !== undefined) {
    updateData.nameNonce = Buffer.from(nameNonce, "base64");
  }
  if (descriptionCiphertext !== undefined) {
    updateData.descriptionCiphertext = descriptionCiphertext
      ? Buffer.from(descriptionCiphertext, "base64")
      : null;
  }
  if (descriptionNonce !== undefined) {
    updateData.descriptionNonce = descriptionNonce
      ? Buffer.from(descriptionNonce, "base64")
      : null;
  }

  const [updated] = await db
    .update(notebooks)
    .set(updateData)
    .where(and(eq(notebooks.id, id), eq(notebooks.userId, session.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Notebook not found" }, { status: 404 });
  }

  return NextResponse.json({ notebook: serializeNotebook(updated) });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  try {
    const [deleted] = await db
      .delete(notebooks)
      .where(and(eq(notebooks.id, id), eq(notebooks.userId, session.userId)))
      .returning({ id: notebooks.id });

    if (!deleted) {
      return NextResponse.json({ error: "Notebook not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id: deleted.id });
  } catch (err: unknown) {
    const pgErr = err as { code?: string; cause?: { code?: string } };
    if (pgErr.code === "23503" || pgErr.cause?.code === "23503") {
      return NextResponse.json(
        { error: "Cannot delete notebook while it still contains notes or sub-notebooks" },
        { status: 409 }
      );
    }
    console.error("Delete notebook error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
