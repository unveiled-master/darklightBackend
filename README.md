# Darklight Backend

NestJS document intelligence API with a single, shared admin-managed knowledge base.

## Access model

- Administrators are the only principals allowed to upload, replace, or delete knowledge-base documents.
- All authenticated users can ask questions against the entire shared document collection.
- Documents are not partitioned by uploader or end user. Retrieval searches all ready chunks in the shared corpus.
- Conversations belong to individual users; users must not be able to read another user's conversation history.
- Document uploader metadata is retained for administration and audit purposes, not for restricting retrieval.

## Stack

- NestJS 11 / TypeScript
- Prisma ORM 8 PostgreSQL contract workflow
- PostgreSQL + pgvector
- OpenAI embeddings and chat models

## Setup

Use a current Node.js LTS release and Docker.

```bash
npm install
cp .env.example .env
# Set DATABASE_URL and OPENAI_API_KEY
docker compose up -d
npm run contract:emit
npm run db:update
npm run start:dev
```

Prisma ORM 8's contract workflow generates the runtime artifacts. Review the current Prisma ORM 8 release-channel status before production adoption.

## RAG flow

1. An administrator uploads a document.
2. The backend extracts text, splits it into overlapping chunks, generates embeddings and stores the chunks in pgvector.
3. A user submits a question.
4. The backend embeds the question and searches all ready chunks in the shared knowledge base.
5. The most relevant passages are sent as context to the OpenAI chat model.
6. The answer includes source references; conversation history remains scoped to its owner.

## Security requirements for the next implementation stage

Implement authentication and role-based authorization before exposing upload/delete endpoints. Protect document management with an ADMIN role. Protect conversation reads and writes by authenticated user identity. Never accept user IDs or roles from request bodies as authorization proof.
