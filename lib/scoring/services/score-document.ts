import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { chunks, documents } from "@/db/schema";
import { NotFoundError } from "@/lib/common/service-errors";

import { SCORING_WEIGHTS } from "../config";
import type {
  ScoreDocumentParams,
  ScoreDocumentResult,
  ScoringDimensions,
} from "../types";
import { combineScores } from "../utils/combine-scores";
import { detectNearDuplicate } from "../utils/detect-near-duplicate";
import { scoreCompleteness } from "../utils/score-completeness";
import { scoreFreshness } from "../utils/score-freshness";
import { scoreRelevance } from "../utils/score-relevance";
import { scoreSourceCredibility } from "../utils/score-source-credibility";

/**
 * Scores a document across multiple quality dimensions, detects near-duplicates,
 * and persists results to both `documents` and their `chunks` (denormalized).
 *
 * Steps:
 *   1. Fetch the document.
 *   2. Compute dimension scores in parallel where possible.
 *   3. Combine into a single quality_score.
 *   4. Detect near-duplicates via chunk embedding similarity.
 *   5. Persist to documents + denormalize to chunks.
 */
export async function scoreDocument(
  params: ScoreDocumentParams,
): Promise<ScoreDocumentResult> {
  const { documentId } = params;

  const [doc] = await db
    .select()
    .from(documents)
    .where(eq(documents.id, documentId))
    .limit(1);

  if (!doc) {
    throw new NotFoundError("document", documentId);
  }

  // Run rule-based dimensions synchronously (no I/O), relevance via LLM async.
  const [relevanceScore, nearDuplicate] = await Promise.all([
    scoreRelevance(doc.rawContent, doc.title),
    detectNearDuplicate(documentId, doc.createdAt),
  ]);

  const dimensions: ScoringDimensions = {
    sourceCredibility: {
      score: scoreSourceCredibility(doc.sourceKey),
      weight: SCORING_WEIGHTS.sourceCredibility,
    },
    completeness: {
      score: scoreCompleteness(doc.rawContent, doc.title, doc.metadata),
      weight: SCORING_WEIGHTS.completeness,
    },
    freshness: {
      score: scoreFreshness(doc.createdAt, doc.metadata),
      weight: SCORING_WEIGHTS.freshness,
    },
    relevance: {
      score: relevanceScore,
      weight: SCORING_WEIGHTS.relevance,
    },
  };

  const qualityScore = combineScores(dimensions);
  const { isDuplicate, canonicalId } = nearDuplicate;

  await db
    .update(documents)
    .set({ qualityScore, isDuplicate, canonicalId })
    .where(eq(documents.id, documentId));

  // Denormalize scoring fields to all chunks of this document.
  await db
    .update(chunks)
    .set({ qualityScore, isDuplicate })
    .where(eq(chunks.documentId, documentId));

  return { documentId, qualityScore, isDuplicate, canonicalId };
}
