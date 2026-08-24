ALTER TABLE "pending_classifications" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "topic_creation_job_runs" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "pending_classifications" CASCADE;--> statement-breakpoint
DROP TABLE "topic_creation_job_runs" CASCADE;--> statement-breakpoint
DROP INDEX "idx_topics_status";--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "source_document_id" uuid;--> statement-breakpoint
ALTER TABLE "topics" ADD CONSTRAINT "topics_source_document_id_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_topics_verified" ON "topics" USING btree ("verified");--> statement-breakpoint
CREATE INDEX "idx_topics_source_document" ON "topics" USING btree ("source_document_id");--> statement-breakpoint
ALTER TABLE "topics" DROP COLUMN "status";