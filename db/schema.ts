import { sql } from "drizzle-orm";
import {
  pgVector1024,
  pgVector1536,
  tsvector,
} from "@/db/pgvector";
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom().notNull(),
    docType: text("doc_type").notNull(),
    sourceKey: text("source_key").notNull(),
    sourceName: text("source_name").notNull(),
    sourceId: text("source_id").notNull(),
    title: text("title"),
    rawContent: text("raw_content").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    embeddingStatus: text("embedding_status").notNull().default("pending"),
    /** Weighted average of all scoring dimensions. Null until scored. */
    qualityScore: real("quality_score"),
    /** True when this document is a near-duplicate of another. */
    isDuplicate: boolean("is_duplicate").notNull().default(false),
    /** Points to the original document when isDuplicate is true. */
    canonicalId: uuid("canonical_id"),
    /** When the content was originally published by the source (from meta.publishedAt). Null if unknown. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("idx_documents_source").on(
      table.docType,
      table.sourceKey,
      table.sourceId,
    ),
    index("idx_documents_doc_type").on(table.docType),
    index("idx_documents_source_key").on(table.docType, table.sourceKey),
    index("idx_documents_published_at").on(table.publishedAt.desc()),
    index("idx_documents_created_at").on(table.createdAt.desc()),
    index("idx_documents_metadata").using(
      "gin",
      sql`${table.metadata} jsonb_path_ops`,
    ),
    index("idx_documents_status")
      .on(table.embeddingStatus)
      .where(sql`${table.embeddingStatus} <> 'chunked'`),
    index("idx_documents_quality_score").on(table.qualityScore),
    index("idx_documents_is_duplicate").on(table.isDuplicate),
    foreignKey({
      columns: [table.canonicalId],
      foreignColumns: [table.id],
    }),
  ],
);

export type Document = typeof documents.$inferSelect;
export type NewDocument = typeof documents.$inferInsert;

export const chunks = pgTable(
  "chunks",
  {
    id: uuid("id").primaryKey().defaultRandom().notNull(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    embedding: pgVector1536("embedding").notNull(),
    docType: text("doc_type").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    contentTsv: tsvector("content_tsv").generatedAlwaysAs(
      (): ReturnType<typeof sql> => sql`to_tsvector('simple', content)`,
    ),
    embeddingModel: text("embedding_model")
      .notNull()
      .default("text-embedding-3-small"),
    embeddingVersion: text("embedding_version").notNull().default("v1"),
    contentType: text("content_type").notNull().default("text"),
    mediaUrl: text("media_url"),
    mediaMetadata: jsonb("media_metadata").$type<Record<string, unknown>>(),
    embeddingMultimodal: pgVector1024("embedding_multimodal"),
    topicSlugs: text("topic_slugs").array().default([]),
    /** Denormalized from documents.quality_score for fast vector-search filtering. */
    qualityScore: real("quality_score"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_chunks_embedding_hnsw")
      .using("hnsw", table.embedding.op("vector_cosine_ops"))
      .with({ m: 16, ef_construction: 64 }),
    index("idx_chunks_embedding_mm_hnsw")
      .using("hnsw", table.embeddingMultimodal.op("vector_cosine_ops"))
      .with({ m: 16, ef_construction: 64 })
      .where(sql`${table.embeddingMultimodal} IS NOT NULL`),
    index("idx_chunks_content_tsv").using("gin", table.contentTsv),
    index("idx_chunks_topic_slugs").using("gin", table.topicSlugs),
    index("idx_chunks_doc_type").on(table.docType),
    index("idx_chunks_content_type").on(table.contentType),
    index("idx_chunks_published_at").on(table.publishedAt.desc()),
    index("idx_chunks_metadata").using(
      "gin",
      sql`${table.metadata} jsonb_path_ops`,
    ),
    index("idx_chunks_document_id").on(table.documentId),
    index("idx_chunks_type_recency").on(
      table.docType,
      table.publishedAt.desc(),
    ),
    index("idx_chunks_quality_score").on(table.qualityScore),
  ],
);

export type Chunk = typeof chunks.$inferSelect;
export type NewChunk = typeof chunks.$inferInsert;

export const topics = pgTable(
  "topics",
  {
    id: uuid("id").primaryKey().defaultRandom().notNull(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    parentId: uuid("parent_id"),
    description: text("description"),
    /** Admin has reviewed this topic (LLM-created topics start false). */
    verified: boolean("verified").notNull().default(false),
    createdBy: text("created_by").notNull().default("admin"),
    /** Document that triggered auto-creation. Null for admin-created topics. */
    sourceDocumentId: uuid("source_document_id").references(
      () => documents.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    foreignKey({
      columns: [table.parentId],
      foreignColumns: [table.id],
    }),
    index("idx_topics_parent").on(table.parentId),
    index("idx_topics_verified").on(table.verified),
    index("idx_topics_source_document").on(table.sourceDocumentId),
  ],
);

export type Topic = typeof topics.$inferSelect;
export type NewTopic = typeof topics.$inferInsert;

export const documentTopics = pgTable(
  "document_topics",
  {
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    confidence: real("confidence").notNull().default(1),
    assignedBy: text("assigned_by").notNull().default("llm_classifier"),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.documentId, table.topicId] }),
    index("idx_document_topics_topic").on(table.topicId),
    index("idx_document_topics_document").on(table.documentId),
  ],
);

export type DocumentTopic = typeof documentTopics.$inferSelect;
export type NewDocumentTopic = typeof documentTopics.$inferInsert;

export const topicDigests = pgTable(
  "topic_digests",
  {
    id: uuid("id").primaryKey().defaultRandom().notNull(),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    /** LLM-generated summary. Null until digest is generated. */
    summary: text("summary"),
    /** Chunk IDs used to generate the summary. */
    sourceChunkIds: uuid("source_chunk_ids").array(),
    generatedAt: timestamp("generated_at", { withTimezone: true }),
    /** Number of non-duplicate documents in this period. */
    docCount: integer("doc_count"),
    /** Average quality_score of documents in this period. */
    avgQualityScore: real("avg_quality_score"),
    /**
     * Precomputed trend signal: doc_count * avg_quality_score * recency_weight.
     * Higher = more trending.
     */
    trendScore: real("trend_score"),
    /** Rank within the same period (1 = hottest topic). Null until computed. */
    trendRank: integer("trend_rank"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_topic_digests_topic").on(table.topicId, table.periodEnd.desc()),
    index("idx_topic_digests_trend").on(
      table.periodStart,
      table.trendScore,
    ),
  ],
);

export type TopicDigest = typeof topicDigests.$inferSelect;
export type NewTopicDigest = typeof topicDigests.$inferInsert;
