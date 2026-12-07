ALTER TABLE "ai_drafts" DROP CONSTRAINT "ai_drafts_document_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "ai_drafts" ADD CONSTRAINT "ai_drafts_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;