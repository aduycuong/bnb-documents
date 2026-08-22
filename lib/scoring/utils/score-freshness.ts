import { FRESHNESS_HALF_LIFE_DAYS } from "../config";

/**
 * Scores content freshness using exponential decay.
 *
 * Formula: score = 2^(-daysSincePublished / FRESHNESS_HALF_LIFE_DAYS)
 *   - Published today  → 1.0
 *   - Published 90 days ago (half-life) → ~0.5
 *   - Published 180 days ago → ~0.25
 *   - Published 365 days ago → ~0.07
 *
 * Uses metadata.published_at if available, falls back to createdAt.
 *
 * @returns Score in (0, 1]. Higher = fresher.
 */
export function scoreFreshness(
  createdAt: Date,
  metadata: Record<string, unknown>,
): number {
  const publishedAt = parsePublishedAt(metadata["published_at"]);
  const referenceDate = publishedAt ?? createdAt;

  const msPerDay = 1000 * 60 * 60 * 24;
  const daysSince = (Date.now() - referenceDate.getTime()) / msPerDay;

  if (daysSince < 0) return 1.0;

  return Math.pow(2, -daysSince / FRESHNESS_HALF_LIFE_DAYS);
}

function parsePublishedAt(value: unknown): Date | null {
  if (!value) return null;

  if (value instanceof Date) return value;

  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  return null;
}
