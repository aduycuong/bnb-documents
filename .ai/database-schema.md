# Database Schema

Neon Postgres with `vector` and `pg_trgm` extensions. Drizzle schema lives in `db/schema.ts`; migrations are generated into `drizzle/`.

## Extensions (manual)

Apply before or alongside the first migration:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

## Tables

### documents

One row per source item. `doc_type` is format classification (website, news, social_post, etc.). Topic assignment is in `document_topics`.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | `gen_random_uuid()` |
| doc_type | TEXT | NOT NULL |
| source_id | TEXT | External id / URL for dedup |
| title | TEXT | |
| raw_content | TEXT | NOT NULL |
| metadata | JSONB | Default `{}`, type-specific fields |
| embedding_status | TEXT | Default `pending` — `pending` \| `chunked` \| `failed` |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | Auto-updated via Drizzle `$onUpdate` on app updates |

**Indexes:** unique partial on `(doc_type, source_id)` where `source_id IS NOT NULL`; GIN on metadata; partial on `embedding_status <> 'chunked'`.

### chunks

RAG query table. `topic_slugs` is denormalized from `document_topics` (see ops doc).

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| document_id | UUID FK → documents | ON DELETE CASCADE |
| chunk_index | INT | |
| content | TEXT | |
| embedding | VECTOR(1536) | text-embedding-3-small |
| doc_type | TEXT | Denormalized |
| published_at | TIMESTAMPTZ | |
| metadata | JSONB | |
| content_tsv | TSVECTOR | Generated: `to_tsvector('simple', content)` |
| embedding_model | TEXT | Default `text-embedding-3-small` |
| embedding_version | TEXT | Default `v1` |
| content_type | TEXT | `text` \| `image_caption` \| `image_native` |
| media_url | TEXT | |
| media_metadata | JSONB | |
| embedding_multimodal | VECTOR(1024) | Optional multimodal embedding |
| topic_slugs | TEXT[] | Default `{}` |
| created_at | TIMESTAMPTZ | |

**Indexes:** HNSW on `embedding` and partial HNSW on `embedding_multimodal`; GIN on `content_tsv`, `topic_slugs`, metadata.

### topics

Admin-managed subject/industry taxonomy. Optional hierarchy via `parent_id`.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| slug | TEXT UNIQUE | |
| name | TEXT | |
| parent_id | UUID FK → topics | |
| description | TEXT | |
| status | TEXT | Default `active` — `active` \| `pending_review` |
| created_by | TEXT | Default `admin` |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | Auto-updated via Drizzle `$onUpdate` on app updates |

### document_topics

LLM (or admin) assignments of documents to topics.

| Column | Type | Notes |
|--------|------|-------|
| document_id | UUID FK | Composite PK with topic_id |
| topic_id | UUID FK | |
| confidence | REAL | Default 1.0 |
| assigned_by | TEXT | Default `llm_classifier` |
| assigned_at | TIMESTAMPTZ | |

### pending_classifications

Documents the classifier could not match. Queue for auto-topic creation.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| document_id | UUID UNIQUE FK | |
| queued_at | TIMESTAMPTZ | |
| expires_at | TIMESTAMPTZ | Default now + 30 days |
| attempt_count | INT | Default 1 |
| last_attempted | TIMESTAMPTZ | |

### topic_creation_job_runs

Audit trail for auto-topic-creation jobs.

### topic_digests

Precomputed LLM summaries per topic and time period.

## Triggers & functions (manual)

Not represented in Drizzle schema. Reference SQL is in `db/manual/`:

- `db/manual/extensions.sql` — `vector` and `pg_trgm` extensions
- `db/manual/triggers.sql` — `sync_chunk_topics()` + trigger on `document_topics` (also drops legacy `updated_at` triggers if present)

Add these via a custom migration or run the reference SQL after `db:migrate` if not already applied.

## Drizzle client

- Config: `drizzle.config.ts` (schema `./db/schema.ts`, output `./drizzle`)
- Runtime: `lib/db.ts` using `@neondatabase/serverless` + `drizzle-orm/neon-http`
