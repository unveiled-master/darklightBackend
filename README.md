# Darklight Backend

NestJS API foundation for document-based Retrieval-Augmented Generation (RAG).

## Stack
- NestJS 11 / TypeScript
- Prisma ORM 8 (PostgreSQL release candidate)
- PostgreSQL + pgvector
- OpenAI embeddings and chat models

## Setup
Use Node.js 24.11+ and PostgreSQL 15+.
```bash
npm install
cp .env.example .env
# Set DATABASE_URL and OPENAI_API_KEY
docker compose up -d
npx prisma@latest orm init --yes --target postgres --authoring psl --write-env
npm run contract:emit
npm run db:update
npm run start:dev
```

The Prisma ORM 8 initializer generates the PostgreSQL runtime and contract artifacts. The initial branch currently contains the NestJS/Prisma project foundation; document ingestion, vector retrieval, and chat endpoints are the next implementation stage.

## Architecture
Documents are intended to be extracted, chunked, embedded and stored in pgvector. Chat requests embed the question, retrieve the nearest chunks, and provide them as bounded context to OpenAI. Prisma handles application records; parameterized SQL handles pgvector operators and vector columns.
