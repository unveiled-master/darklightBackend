# Darklight Backend

NestJS document intelligence API with a shared development-board knowledge base and a private server-rendered administrator workspace.

## Private knowledge-base administration

The backend includes a Handlebars-rendered administrator page at `/admin`. It allows the administrator to:

- Upload PDF development-board documents into the existing RAG ingestion pipeline.
- View document status, indexed chunk counts, file sizes and upload dates.
- Remove documents from the knowledge base.
- Reindex chunks whose embeddings are missing.

The admin page and document-management API routes use HTTP Basic authentication. Configure both `ADMIN_USERNAME` and `ADMIN_PASSWORD` as environment variables before starting the service. Use a long, unique password and keep both values in your hosting provider's secret environment settings; never commit real credentials.

The following existing RAG management routes are also protected by the same credentials so the upload restriction cannot be bypassed by calling the API directly:

- `POST /api/rag/documents`
- `GET /api/rag/documents`
- `GET /api/rag/documents/:id`
- `DELETE /api/rag/documents/:id`
- `POST /api/rag/reindex`

The question-answering endpoint `POST /api/rag/query` remains available to the application. The RAG service, chunking, embedding, retrieval and answer-generation implementation are not changed by the admin interface.

## Stack

- NestJS 11 / TypeScript
- Handlebars server-side templates
- Prisma 7.10.1 for schema and migration tooling
- PostgreSQL + pgvector, accessed with parameterized SQL
- OpenRouter NVIDIA Nemotron 3.5 Embed 1B (free) for multilingual embeddings
- OpenRouter free-model router for answer generation

## Setup

Use Node.js 22+ and Docker with the pgvector image.

```bash
npm install
# Set DATABASE_URL, OPENROUTER_API_KEY, ADMIN_USERNAME and ADMIN_PASSWORD in .env
docker compose up -d
npm run db:setup
npm run start:dev
```

`.env` is the active configuration file for both the NestJS server and Prisma CLI. `.env.example` is reference documentation only; the application does not load configuration from it.

## AI configuration

The backend uses OpenRouter for both embedding generation and answer generation. It does not download or load any transformer model locally, so Render does not need to store model weights or allocate memory for an ONNX runtime.

Default models:

- Embeddings: `nvidia/nemotron-3.5-embed-1b:free` (2,048 dimensions)
- Answer generation: `openrouter/free` (routes to an available free chat model)

Both use the same `OPENROUTER_API_KEY`. You can override the model IDs and embedding dimensions through environment variables. Free endpoints are rate-limited and availability can vary. Embedding inputs are sent in batches (32 by default) to reduce the number of API requests.

The embedding model and the PostgreSQL vector column must always use the same dimensions. If you change the embedding model to one with a different output size, update `OPENROUTER_EMBEDDING_DIMENSIONS` and the Prisma migration/schema accordingly, then regenerate every document embedding.

## Chunking and retrieval

To avoid loading a tokenizer, PDF page text is split into whitespace-delimited word chunks. The existing `CHUNK_SIZE_TOKENS` and `CHUNK_OVERLAP_TOKENS` environment names are retained for compatibility, but their values now represent approximate word counts. Defaults are 100 words per chunk with 20 words of overlap. Text is lowercased consistently before embedding; stored passages preserve their original casing.

Retrieval ignores matches below `RAG_MIN_SIMILARITY` (default `0.35`) so unrelated passages are less likely to be returned. The threshold may need tuning against the new embedding model and your own documents.

## Upgrading existing databases

The OpenRouter migration changes the vector column from 384 to 2,048 dimensions and clears the old embeddings. MiniLM vectors cannot be reused with Nemotron because embeddings from different models are not compatible.

Deploy the migration before using the new code:

```bash
npm run prisma:migrate:deploy
```

Then regenerate the embeddings for existing documents:

```bash
curl -X POST https://YOUR_API_HOST/api/rag/reindex -u "$ADMIN_USERNAME:$ADMIN_PASSWORD"
```

The reindex endpoint fills missing vectors in batches. If the free model reaches its request limit, wait for the limit to reset and call reindex again; already-generated vectors are retained.

The RAG service continues to use `pg` directly for relational and vector queries. Prisma 7 migration commands are available as `npm run prisma:migrate:status`, `npm run prisma:migrate:dev -- --name <name>`, and `npm run prisma:migrate:deploy`.

## RAG flow

1. An administrator uploads a PDF document through the private admin page or authenticated management endpoint.
2. The existing backend extracts text and splits it into overlapping word-based chunks.
3. Chunk batches are sent to OpenRouter for 2,048-dimensional embeddings and stored in pgvector.
4. A user submits a question, which is embedded using the same model.
5. PostgreSQL retrieves the most relevant passages.
6. The passages and question are sent to OpenRouter's free chat model router.
7. The answer includes source references with document and page metadata.

## API

- `POST /api/rag/documents` - protected multipart upload with a `file` field.
- `GET /api/rag/documents` - protected document list.
- `GET /api/rag/documents/:id` - protected document metadata.
- `DELETE /api/rag/documents/:id` - protected document removal.
- `POST /api/rag/query` - JSON body `{ "query": "...", "topK": 6 }`; returns a grounded answer and source passages.
- `POST /api/rag/reindex` - protected embedding reindex operation.
