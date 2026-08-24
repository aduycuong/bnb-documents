ALTER TABLE "topic_digests" ALTER COLUMN "summary" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "topic_digests" ALTER COLUMN "source_chunk_ids" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "topic_digests" ALTER COLUMN "generated_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "topic_digests" ALTER COLUMN "generated_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "chunks" ADD COLUMN "quality_score" real;--> statement-breakpoint
ALTER TABLE "chunks" ADD COLUMN "is_duplicate" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "quality_score" real;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "is_duplicate" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "canonical_id" uuid;--> statement-breakpoint
ALTER TABLE "topic_digests" ADD COLUMN "doc_count" integer;--> statement-breakpoint
ALTER TABLE "topic_digests" ADD COLUMN "avg_quality_score" real;--> statement-breakpoint
ALTER TABLE "topic_digests" ADD COLUMN "trend_score" real;--> statement-breakpoint
ALTER TABLE "topic_digests" ADD COLUMN "trend_rank" integer;--> statement-breakpoint
ALTER TABLE "topic_digests" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_canonical_id_documents_id_fk" FOREIGN KEY ("canonical_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_chunks_quality_score" ON "chunks" USING btree ("quality_score");--> statement-breakpoint
CREATE INDEX "idx_chunks_is_duplicate" ON "chunks" USING btree ("is_duplicate");--> statement-breakpoint
CREATE INDEX "idx_documents_quality_score" ON "documents" USING btree ("quality_score");--> statement-breakpoint
CREATE INDEX "idx_documents_is_duplicate" ON "documents" USING btree ("is_duplicate");--> statement-breakpoint
CREATE INDEX "idx_topic_digests_trend" ON "topic_digests" USING btree ("period_start","trend_score");