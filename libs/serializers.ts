import { notebooks, notes } from "@/libs/schema";

export function serializeNotebook(row: typeof notebooks.$inferSelect) {
  return {
    ...row,
    nameCiphertext: row.nameCiphertext.toString("base64"),
    nameNonce: row.nameNonce.toString("base64"),
    descriptionCiphertext: row.descriptionCiphertext?.toString("base64") ?? null,
    descriptionNonce: row.descriptionNonce?.toString("base64") ?? null,
  };
}

export function serializeNote(row: typeof notes.$inferSelect) {
  return {
    ...row,
    titleCiphertext: row.titleCiphertext.toString("base64"),
    titleNonce: row.titleNonce.toString("base64"),
  };
}
