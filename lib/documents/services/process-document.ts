import { z } from "zod";

import { scoreDocument } from "@/lib/scoring/services/score-document";

export const processDocumentPayloadSchema = z.object({
  documentId: z.string().uuid("documentId must be a valid UUID"),
});

export type ProcessDocumentPayload = z.infer<
  typeof processDocumentPayloadSchema
>;

/**
 * QStash job handler: process a newly created document.
 *
 * Steps:
 *   1. Validate payload.
 *   2. Score — compute quality_score across all dimensions and detect near-duplicates.
 *      Near-duplicate detection requires chunks to exist (embedding_status = 'chunked').
 *      If no chunks exist yet, dedup is skipped and only dimension scores are written.
 *
 * Embedding is a separate pipeline step (embedding_status tracks its state).
 * For best near-duplicate detection results, enqueue this job after embedding completes.
 */
export async function processDocument(payload: unknown): Promise<void> {
  const parsed = processDocumentPayloadSchema.safeParse(payload);

  if (!parsed.success) {
    throw new Error(
      `[process-document] Invalid payload: ${JSON.stringify(parsed.error.flatten())}`,
    );
  }

  const { documentId } = parsed.data;

  console.log(`[process-document] Starting for document ${documentId}`);

  const result = await scoreDocument({ documentId });

  console.log(
    `[process-document] Scored document ${documentId}: ` +
      `quality=${result.qualityScore} ` +
      `duplicate=${result.isDuplicate}` +
      (result.canonicalId ? ` canonical=${result.canonicalId}` : ""),
  );
}
