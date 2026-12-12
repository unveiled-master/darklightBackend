# RAG ingestion and retrieval design

## Goal

Implement the RAG resource as a shared PDF knowledge base. The API accepts PDF documents, extracts and chunks their text, stores document metadata and embeddings, and answers queries using the most relevant chunks with source references. Authentication is out of scope for this project.

## Decisions

- Accept PDF uploads only. Reject other MIME types and extensions, and validate that the uploaded content is a readable PDF.
- Store originals under the configured `UPLOAD_DIR`; store document metadata, chunk text, and chunk metadata in PostgreSQL.
- Store embeddings in PostgreSQL with pgvector. Use parameterized SQL for vector writes and similarity searches while retaining Prisma for relational records.
- Use the single shared collection described by the project README. No user, tenant, or collection identifier is required for retrieval.
- Use OpenAI embeddings and chat completion models, configured by the existing environment variables.
- Implement document management and a grounded query endpoint without authentication guards.

## API shape

- `POST /api/rag/documents`: multipart PDF upload. Return the document ID, processing status, and basic file metadata. Processing completes synchronously for this version; failures leave no searchable partial document and return a useful HTTP error.
- `GET /api/rag/documents`: list documents and their status/metadata, without chunk text or embeddings.
- `GET /api/rag/documents/:id`: return one document and its processing metadata.
- `DELETE /api/rag/documents/:id`: remove the document, its chunks, and its stored PDF.
- `POST /api/rag/query`: accept a non-empty query; embed it; retrieve up to the configured top-k ready chunks above the configured similarity threshold; generate an answer from those passages; return the answer and source references containing document ID, original filename, chunk ID, page when available, and similarity.

## Ingestion flow

1. Multer enforces the configured maximum upload size and writes to a controlled temporary/upload location.
2. Validate the PDF signature and extract text with page boundaries preserved where possible.
3. Normalize whitespace and split text into bounded, overlapping chunks using `CHUNK_SIZE` and `CHUNK_OVERLAP`.
4. Reject PDFs with no extractable text with a clear client error.
5. Compute a SHA-256 checksum and use it for duplicate detection.
6. Create embeddings in batches using the configured embedding model and dimension.
7. Persist document and chunk metadata and vector values. Mark a document ready only after all chunks are stored. On any failure, remove staged database records and the stored file, or record a failed document if cleanup itself fails.

## Retrieval and answer flow

1. Validate query length and retrieve count bounds.
2. Embed the query with the same embedding model and dimensions used for ingestion.
3. Search only chunks belonging to ready documents, ordered by cosine distance, and apply the configured similarity floor and top-k limit.
4. If nothing meets the threshold, return a clear no-context response without asking the chat model to invent an answer.
5. Otherwise send bounded retrieved passages to the chat model with instructions to answer from the provided context and state when it is insufficient.
6. Return answer text and source metadata for each passage supplied to the model.

## Persistence and schema

Keep the existing `Document` and `DocumentChunk` relational model. Add a pgvector embedding column to chunks, enable the pgvector extension, and add a vector similarity index appropriate to the configured embedding dimensions. Use a SQL migration for pgvector-specific DDL, and keep Prisma schema/client definitions aligned for regular fields. Enforce the existing unique checksum and `(documentId, chunkIndex)` constraints. A document is searchable only when its status is `READY`.

## Error handling and limits

- Return 400 for invalid/non-PDF/empty-text documents and invalid query payloads.
- Return 404 for missing document IDs.
- Return a conflict response for duplicate checksums.
- Return a service error when database or OpenAI dependencies fail; do not expose API keys or provider internals.
- Keep upload size, chunk size, overlap, top-k, similarity threshold, models, and embedding dimensions configurable from the project environment settings.
- Ensure deleting a document removes its chunks through the relational cascade and removes the original file safely.

## Verification criteria

- A valid text PDF is accepted, produces stable overlapping chunks with page metadata, and becomes searchable only after complete embedding storage.
- Invalid, oversized, non-PDF, image-only, and duplicate uploads fail cleanly without searchable partial data.
- Listing and detail endpoints expose document state without vector data.
- Deletion removes database records and the stored file.
- Query results are ranked by vector similarity, respect readiness, top-k, and threshold, and include source references.
- Empty retrieval does not call the chat model; populated retrieval grounds the answer in returned source passages.
- Configuration errors and provider/database failures surface as controlled API errors.
