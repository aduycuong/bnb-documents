CREATE TABLE "chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"doc_type" text NOT NULL,
	"published_at" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"content_tsv" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
	"embedding_model" text DEFAULT 'text-embedding-3-small' NOT NULL,
	"embedding_version" text DEFAULT 'v1' NOT NULL,
	"content_type" text DEFAULT 'text' NOT NULL,
	"media_url" text,
	"media_metadata" jsonb,
	"embedding_multimodal" vector(1024),
	"topic_slugs" text[] DEFAULT '{}',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_topics" (
	"document_id" uuid NOT NULL,
	"topic_id" uuid NOT NULL,
	"confidence" real DEFAULT 1 NOT NULL,
	"assigned_by" text DEFAULT 'llm_classifier' NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_topics_document_id_topic_id_pk" PRIMARY KEY("document_id","topic_id")
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doc_type" text NOT NULL,
	"source_id" text,
	"title" text,
	"raw_content" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"embedding_status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pending_classifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '30 days' NOT NULL,
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"last_attempted" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pending_classifications_document_id_unique" UNIQUE("document_id")
);
--> statement-breakpoint
CREATE TABLE "topic_creation_job_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"triggered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"pending_count" integer NOT NULL,
	"topics_created" integer DEFAULT 0 NOT NULL,
	"docs_classified" integer DEFAULT 0 NOT NULL,
	"docs_remaining" integer DEFAULT 0 NOT NULL,
	"notified_at" timestamp with time zone,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "topic_digests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"topic_id" uuid NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"summary" text NOT NULL,
	"source_chunk_ids" uuid[] NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"parent_id" uuid,
	"description" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_by" text DEFAULT 'admin' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "topics_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_topics" ADD CONSTRAINT "document_topics_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_topics" ADD CONSTRAINT "document_topics_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_classifications" ADD CONSTRAINT "pending_classifications_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic_digests" ADD CONSTRAINT "topic_digests_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topics" ADD CONSTRAINT "topics_parent_id_topics_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_chunks_embedding_hnsw" ON "chunks" USING hnsw ("embedding" vector_cosine_ops) WITH (m=16,ef_construction=64);--> statement-breakpoint
CREATE INDEX "idx_chunks_embedding_mm_hnsw" ON "chunks" USING hnsw ("embedding_multimodal" vector_cosine_ops) WITH (m=16,ef_construction=64) WHERE "chunks"."embedding_multimodal" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_chunks_content_tsv" ON "chunks" USING gin ("content_tsv");--> statement-breakpoint
CREATE INDEX "idx_chunks_topic_slugs" ON "chunks" USING gin ("topic_slugs");--> statement-breakpoint
CREATE INDEX "idx_chunks_doc_type" ON "chunks" USING btree ("doc_type");--> statement-breakpoint
CREATE INDEX "idx_chunks_content_type" ON "chunks" USING btree ("content_type");--> statement-breakpoint
CREATE INDEX "idx_chunks_published_at" ON "chunks" USING btree ("published_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_chunks_metadata" ON "chunks" USING gin ("metadata" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "idx_chunks_document_id" ON "chunks" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "idx_chunks_type_recency" ON "chunks" USING btree ("doc_type","published_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_document_topics_topic" ON "document_topics" USING btree ("topic_id");--> statement-breakpoint
CREATE INDEX "idx_document_topics_document" ON "document_topics" USING btree ("document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_documents_source" ON "documents" USING btree ("doc_type","source_id") WHERE "documents"."source_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_documents_doc_type" ON "documents" USING btree ("doc_type");--> statement-breakpoint
CREATE INDEX "idx_documents_created_at" ON "documents" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_documents_metadata" ON "documents" USING gin ("metadata" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "idx_documents_status" ON "documents" USING btree ("embedding_status") WHERE "documents"."embedding_status" <> 'chunked';--> statement-breakpoint
CREATE INDEX "idx_pending_class_expires" ON "pending_classifications" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_pending_class_queued" ON "pending_classifications" USING btree ("queued_at");--> statement-breakpoint
CREATE INDEX "idx_topic_job_runs_triggered" ON "topic_creation_job_runs" USING btree ("triggered_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_topic_digests_topic" ON "topic_digests" USING btree ("topic_id","period_end" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_topics_parent" ON "topics" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_topics_status" ON "topics" USING btree ("status");