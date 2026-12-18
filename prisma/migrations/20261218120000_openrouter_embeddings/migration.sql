-- OpenRouter Nemotron 3.5 Embed 1B returns 2048-dimensional vectors.
-- Existing MiniLM vectors are incompatible and must be regenerated.
ALTER TABLE "DocumentChunk"
  ALTER COLUMN "embedding" TYPE vector(2048)
  USING NULL;
