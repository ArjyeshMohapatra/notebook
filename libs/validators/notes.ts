import { z } from "zod";

export const createNotebookSchema = z
  .object({
    parentId: z.string().uuid().nullable().optional(),
    nameCiphertext: z.string().min(1),
    nameNonce: z.string().min(1),
    descriptionCiphertext: z.string().min(1).nullable().optional(),
    descriptionNonce: z.string().min(1).nullable().optional(),
    color: z.string().max(50).nullable().optional(),
    icon: z.string().max(100).nullable().optional(),
    isPinned: z.boolean().optional(),
    position: z.number().int().min(0).optional(),
    encryptionVersion: z.number().int().min(1).optional(),
  })
  .refine(
    (d) => (d.descriptionCiphertext == null) === (d.descriptionNonce == null),
    { message: "descriptionCiphertext and descriptionNonce must both be set or both be null" }
  );

export const updateNotebookSchema = z
  .object({
    parentId: z.string().uuid().nullable().optional(),
    nameCiphertext: z.string().min(1).optional(),
    nameNonce: z.string().min(1).optional(),
    descriptionCiphertext: z.string().min(1).nullable().optional(),
    descriptionNonce: z.string().min(1).nullable().optional(),
    color: z.string().max(50).nullable().optional(),
    icon: z.string().max(100).nullable().optional(),
    isPinned: z.boolean().optional(),
    position: z.number().int().min(0).optional(),
    encryptionVersion: z.number().int().min(1).optional(),
  })
  .refine(
    (d) =>
      (d.descriptionCiphertext === undefined && d.descriptionNonce === undefined) ||
      (d.descriptionCiphertext == null) === (d.descriptionNonce == null),
    { message: "descriptionCiphertext and descriptionNonce must both be set or both be null" }
  );

export const createNoteSchema = z.object({
  notebookId: z.string().uuid().nullable().optional(),
  titleCiphertext: z.string().min(1),
  titleNonce: z.string().min(1),
  isFavorite: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
  encryptionVersion: z.number().int().min(1).optional(),
});

export const updateNoteSchema = z.object({
  notebookId: z.string().uuid().nullable().optional(),
  titleCiphertext: z.string().min(1).optional(),
  titleNonce: z.string().min(1).optional(),
  isFavorite: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
  deletedAt: z.string().datetime().nullable().optional(),
  encryptionVersion: z.number().int().min(1).optional(),
});