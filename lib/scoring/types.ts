import type { ScoringDimensionKey } from "./config";

export type DimensionScore = {
  /** Raw score for this dimension, in [0, 1]. */
  score: number;
  /** Relative weight applied when combining dimensions. */
  weight: number;
};

export type ScoringDimensions = Record<ScoringDimensionKey, DimensionScore>;

export type NearDuplicateResult = {
  isDuplicate: boolean;
  /** ID of the original document if this is a duplicate. */
  canonicalId: string | null;
  /** Best observed avg cosine similarity (informational). */
  similarity: number | null;
};

export type ScoringResult = {
  dimensions: ScoringDimensions;
  /** Weighted average of all dimension scores, in [0, 1]. */
  qualityScore: number;
  nearDuplicate: NearDuplicateResult;
};

export type ScoreDocumentParams = {
  documentId: string;
};

export type ScoreDocumentResult = {
  documentId: string;
  qualityScore: number;
  isDuplicate: boolean;
  canonicalId: string | null;
};
