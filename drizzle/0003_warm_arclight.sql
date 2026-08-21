DROP INDEX "idx_documents_source";--> statement-breakpoint
ALTER TABLE "documents" ALTER COLUMN "source_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "source_key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "source_name" text NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_documents_source_key" ON "documents" USING btree ("doc_type","source_key");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_documents_source" ON "documents" USING btree ("doc_type","source_key","source_id");