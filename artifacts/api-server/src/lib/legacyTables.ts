import { pgTable, text, serial, integer, timestamp, jsonb, vector } from "drizzle-orm/pg-core";

/**
 * Column-accurate Drizzle table definitions matching PostgreSQL tables that
 * predate optional migration columns (storage_key, embedding_vector,
 * embedding_model, embedding_version) so Drizzle INSERT/UPDATE queries never
 * emit `DEFAULT` for non-existent columns.
 */

export const legacyContractsTable = pgTable("contracts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  title: text("title").notNull(),
  fileName: text("file_name").notNull(),
  fileType: text("file_type").notNull(),
  fileSize: integer("file_size").notNull(),
  content: text("content").notNull(),
  status: text("status").notNull().default("processing"),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});

export const legacyContractEmbeddingsTable = pgTable("contract_embeddings", {
  id: serial("id").primaryKey(),
  chunkId: integer("chunk_id").notNull(),
  embedding: text("embedding").notNull(),
  model: text("model").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const legacyLegalChunksTable = pgTable("legal_chunks", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull(),
  parentSection: text("parent_section"),
  chapter: text("chapter"),
  sectionNumber: text("section_number"),
  subsection: text("subsection"),
  heading: text("heading"),
  content: text("content").notNull(),
  normalizedContent: text("normalized_content"),
  tokenCount: integer("token_count"),
  contentHash: text("content_hash"),
  embedding: vector("embedding", { dimensions: 1536 }).notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});
