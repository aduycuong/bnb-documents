import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { CHUNK_EMBEDDING_DIMENSIONS } from "@/db/pgvector";

import {
  NEAR_DUPLICATE_MIN_MATCHES,
  NEAR_DUPLICATE_THRESHOLD,
} from "../config";
import type { NearDuplicateResult } from "../types";

type CandidateRow = {
  document_id: string;
  avg_similarity: number;
  match_count: number;
  candidate_created_at: Date;
};

export type DetectNearDuplicateParams = {
  /** The document being evaluated — excluded from the candidate search. */
  documentId: string;
  /** In-memory chunk embeddings (up to 10 used). */
  embeddings: number[][];
  /** The document's own created_at, used for canonical ordering. */
  createdAt: Date;
};

/**
 * Detects near-duplicate documents using in-memory chunk embeddings.
 *
 * The embeddings are passed directly as vector literals in the SQL VALUES
 * clause, so this can run before chunks are written to the database.
 *
 * Algorithm (same as before, now pre-write):
 *   1. Build a VALUES clause from up to 10 in-memory embedding vectors.
 *   2. For each vector, find the nearest chunk from any OTHER document (HNSW).
 *   3. Group by candidate document_id, average the similarities.
 *   4. If the best candidate has avg similarity >= NEAR_DUPLICATE_THRESHOLD
 *      AND at least NEAR_DUPLICATE_MIN_MATCHES chunk pairs matched,
 *      the document is considered a near-duplicate.
 *   5. The canonical document is the older one (earlier created_at).
 *
 * Returns early with hasMatch=false when no embeddings are provided.
 */
export async function detectNearDuplicate(
  params: DetectNearDuplicateParams,
): Promise<NearDuplicateResult> {
  const { documentId, embeddings, createdAt } = params;

  const sampleEmbeddings = embeddings.slice(0, 10);
  if (sampleEmbeddings.length === 0) {
    return { hasMatch: false, canonicalId: null, duplicateId: null, similarity: null };
  }

  // Build VALUES rows as inline vector literals — safe since values are number[].
  const valuesClause = sampleEmbeddings
    .map((vec) => `('[${vec.join(",")}]'::vector(${CHUNK_EMBEDDING_DIMENSIONS}))`)
    .join(", ");

  const rows = await db.execute<CandidateRow>(sql`
    WITH doc_embeddings (vec) AS (
      VALUES ${sql.raw(valuesClause)}
    ),
    nearest AS (
      SELECT
        de.vec                                         AS source_vec,
        neighbor.document_id                           AS document_id,
        neighbor.created_at                            AS candidate_created_at,
        1 - (de.vec <=> neighbor.embedding)            AS similarity
      FROM doc_embeddings de
      CROSS JOIN LATERAL (
        SELECT c.document_id, c.embedding, c.created_at
        FROM   chunks c
        WHERE  c.document_id != ${documentId}
        ORDER  BY de.vec <=> c.embedding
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
    return { hasMatch: false, canonicalId: null, duplicateId: null, similarity: null };
  }

  const avgSim = Number(best.avg_similarity);
  const matchCount = Number(best.match_count);
  const isAboveThreshold =
    avgSim >= NEAR_DUPLICATE_THRESHOLD &&
    matchCount >= NEAR_DUPLICATE_MIN_MATCHES;

  if (!isAboveThreshold) {
    return { hasMatch: false, canonicalId: null, duplicateId: null, similarity: avgSim };
  }

  const candidateCreatedAt = new Date(best.candidate_created_at);

  // Older document is canonical; newer document is the duplicate.
  // Tie-break: when timestamps are equal the candidate is treated as canonical.
  const currentIsNewer = candidateCreatedAt <= createdAt;

  return {
    hasMatch: true,
    canonicalId: currentIsNewer ? best.document_id : documentId,
    duplicateId: currentIsNewer ? documentId : best.document_id,
    similarity: avgSim,
  };
}
