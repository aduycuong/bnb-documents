import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { NEAR_DUPLICATE_MIN_MATCHES, NEAR_DUPLICATE_THRESHOLD } from "../config";
import type { NearDuplicateResult } from "../types";

type CandidateRow = {
  document_id: string;
  avg_similarity: number;
  match_count: number;
  candidate_created_at: Date;
};

/**
 * Detects near-duplicate documents using chunk-level cosine similarity.
 *
 * Algorithm (Option A — embedding similarity):
 *   1. Take up to 10 chunks from the target document.
 *   2. For each chunk, find the single nearest chunk from any OTHER document (HNSW lookup).
 *   3. Group by candidate document_id and average the similarities.
 *   4. If the best candidate has avg similarity >= NEAR_DUPLICATE_THRESHOLD
 *      AND at least NEAR_DUPLICATE_MIN_MATCHES chunk pairs matched,
 *      the target is considered a near-duplicate.
 *   5. The canonical document is the older one (earlier created_at).
 *
 * Returns early with isDuplicate=false when the document has no chunks yet.
 *
 * @param documentId  - The document being evaluated.
 * @param createdAt   - The document's own created_at, used for canonical ordering.
 */
export async function detectNearDuplicate(
  documentId: string,
  createdAt: Date,
): Promise<NearDuplicateResult> {
  const rows = await db.execute<CandidateRow>(sql`
    WITH doc_chunks AS (
      SELECT id, embedding
      FROM chunks
      WHERE document_id = ${documentId}
      LIMIT 10
    ),
    nearest AS (
      SELECT
        dc.id                                          AS source_chunk_id,
        neighbor.document_id                           AS document_id,
        neighbor.created_at                            AS candidate_created_at,
        1 - (dc.embedding <=> neighbor.embedding)      AS similarity
      FROM doc_chunks dc
      CROSS JOIN LATERAL (
        SELECT c.document_id, c.embedding, c.created_at
        FROM   chunks c
        WHERE  c.document_id != ${documentId}
        ORDER  BY dc.embedding <=> c.embedding
        LIMIT  1
      ) neighbor
    )
    SELECT
      document_id,
      AVG(similarity)::float         AS avg_similarity,
      COUNT(*)::int                  AS match_count,
      MIN(candidate_created_at)      AS candidate_created_at
    FROM nearest
    GROUP BY document_id
    ORDER BY avg_similarity DESC
    LIMIT 1
  `);

  const best = rows.rows[0] as CandidateRow | undefined;

  if (!best) {
    return { isDuplicate: false, canonicalId: null, similarity: null };
  }

  const avgSim = Number(best.avg_similarity);
  const matchCount = Number(best.match_count);
  const isAboveThreshold =
    avgSim >= NEAR_DUPLICATE_THRESHOLD &&
    matchCount >= NEAR_DUPLICATE_MIN_MATCHES;

  if (!isAboveThreshold) {
    return { isDuplicate: false, canonicalId: null, similarity: avgSim };
  }

  // The canonical document is whichever was created first.
  const candidateCreatedAt = new Date(best.candidate_created_at);
  const canonicalId =
    candidateCreatedAt <= createdAt ? best.document_id : null;

  return {
    isDuplicate: canonicalId !== null,
    canonicalId,
    similarity: avgSim,
  };
}
