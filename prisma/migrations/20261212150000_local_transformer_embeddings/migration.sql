-- Vectors from the previous 1536-dimensional model cannot be reused. Keep the
-- source chunks and clear their embeddings so /api/rag/reindex can regenerate them.
DROP INDEX IF EXISTS "DocumentChunk_embedding_hnsw_idx";

ALTER TABLE "DocumentChunk"
  ALTER COLUMN "embedding" TYPE vector(384)
  USING NULL;

CREATE INDEX "DocumentChunk_embedding_hnsw_idx"
  ON "DocumentChunk" USING hnsw ("embedding" vector_cosine_ops);
