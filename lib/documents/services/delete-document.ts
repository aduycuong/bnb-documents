import { db } from "@/lib/db";
import { documents } from "@/db/schema";
import { eq } from "drizzle-orm";
import { NotFoundError } from "@/lib/common/service-errors";
import type { DeleteDocumentParams, DeleteDocumentResult } from "@/lib/documents/types";

export async function deleteDocument(
  params: DeleteDocumentParams,
): Promise<DeleteDocumentResult> {
  const [deleted] = await db
    .delete(documents)
    .where(eq(documents.id, params.id))
    .returning({ id: documents.id });

  if (!deleted) {
    throw new NotFoundError("document", params.id);
  }

  return {
    id: deleted.id,
    message: `Document ${deleted.id} deleted successfully`,
  };
}
