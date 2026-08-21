import { db } from "@/lib/db";
import { documents } from "@/db/schema";
import { eq } from "drizzle-orm";
import { NotFoundError } from "@/lib/common/service-errors";
import type { UpdateDocumentParams, UpdateDocumentResult } from "@/lib/documents/types";

export async function updateDocument(
  params: UpdateDocumentParams,
): Promise<UpdateDocumentResult> {
  const { id, rawContent, ...rest } = params;

  const updates: Partial<typeof documents.$inferInsert> = { ...rest };

  if (rawContent !== undefined) {
    updates.rawContent = rawContent;
    updates.embeddingStatus = "pending";
  }

  const [doc] = await db
    .update(documents)
    .set(updates)
    .where(eq(documents.id, id))
    .returning();

  if (!doc) {
    throw new NotFoundError("document", id);
  }

  return doc;
}
