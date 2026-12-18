# Darklight Backend

NestJS document intelligence API with a single shared knowledge base.

## Knowledge base

- The API exposes one shared document collection.
- Authentication is not required for this project.
- Uploads accept PDF files only. Scanned PDFs without an embedded text layer are not supported because OCR is not included.

## Stack

- NestJS 11 / TypeScript
- Prisma 7.10.1 for schema and migration tooling
- PostgreSQL + pgvector, accessed with parameterized SQL
- OpenRouter-hosted NVIDIA Nemotron 3.5 Embed 1B (free) for multilingual embeddings
- OpenRouter free-model router for answer generation

## Setup

Use Node.js 22+ and Docker with the pgvector image.

```bash
npm install
# Edit the existing .env file: set DATABASE_URL and OPENROUTER_API_KEY
docker compose up -d
npm run db:setup
npm run start:dev
```

`.env` is the active configuration file for both the NestJS server and Prisma CLI. `.env.example` is reference documentation only; the application does not load configuration from it.

`db:setup` creates the relational tables, enables pgvector, and adds the HNSW index. The multilingual MiniLM transformer runs locally in Node.js and emits normalized 384-dimensional vectors. Its model files download from Hugging Face on first use and are cached in `storage/transformers` (or `TRANSFORMERS_CACHE_DIR`) for later requests and server restarts. The loaded pipeline is also kept in memory and shared across requests. `OPENROUTER_API_KEY` is used only to generate natural-language answers; PDF ingestion and vector retrieval do not need it.

Chunks are split using the transformer's tokenizer so that they fit the model context. Text is lowercased for embedding consistently across documents and queries, while stored passages keep their original casing. The defaults are 100 tokens per chunk with 20 tokens of overlap.

Retrieval ignores matches below `RAG_MIN_SIMILARITY` (default `0.35`) so unrelated passages are less likely to be returned.

If you are upgrading from 1536-dimensional embeddings, run the database migrations and then `POST /api/rag/reindex` to regenerate embeddings for existing chunks. The migration clears old vectors because embeddings from different models and dimensions cannot be reused.

The RAG service continues to use `pg` directly for relational and vector queries. Prisma 7 migration commands are available as `npm run prisma:migrate:status`, `npm run prisma:migrate:dev -- --name <name>`, and `npm run prisma:migrate:deploy`.

## RAG flow

1. A client uploads a PDF document.
2. The backend extracts text, splits it into tokenizer-sized overlapping chunks, sends chunk batches to OpenRouter for embeddings, and stores 2048-dimensional vectors in pgvector.
3. A user submits a question.
4. The backend embeds the question and searches all ready chunks in the shared knowledge base.
5. The most relevant passages are sent with the question to OpenRouter's chat completions endpoint (requires `OPENROUTER_API_KEY`).
6. The answer includes source references with document and page metadata.

## API

- `POST /api/rag/documents` - multipart upload with a `file` field.
- `GET /api/rag/documents` - list documents and chunk counts.
- `GET /api/rag/documents/:id` - get document metadata.
- `DELETE /api/rag/documents/:id` - remove a document and its chunks.
- `POST /api/rag/query` - JSON body `{ "query": "...", "topK": 6 }`; returns a grounded answer and source passages.
- `POST /api/rag/reindex` - regenerates OpenRouter embeddings for chunks whose vectors are missing after a model or schema change.

All endpoints are unauthenticated, as required for this project.
