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

One row per ingested item. Topic assignment is in `document_topics`.

**Source model (three levels — all required):**

| Level | Column | Purpose | Examples |
|-------|--------|---------|----------|
| Content type | `doc_type` | What kind of content the item is | `news`, `post`, `review`, `legal`, `comment`, `guide`, … |
| Instance | `source_key` + `source_name` | Which platform/source the item came from | `techcrunch`, `tripadvisor`, `reddit:r/travel`, `facebook:pageId` |
| Item | `source_id` | External item id from the source (dedup) | Platform post id, article id — **not** a URL |

`doc_type` describes the **nature of the content**, not the platform. The same `doc_type` (e.g. `review`) can appear from many different platforms, each distinguished by its own `source_key`.

`source_id` is unique only within a source: dedup uses `(doc_type, source_key, source_id)`. URLs and other canonical links belong in `metadata` (e.g. `metadata.url`).

**`doc_type` values (open set — extend as needed):**

| Value | Description |
|-------|-------------|
| `news` | News articles and press releases |
| `post` | Social media posts, forum threads, blog entries |
| `review` | User or editorial reviews (hotels, products, services, …) |
| `legal` | Legal documents, terms of service, contracts, regulations |
| `comment` | Comments or replies on other content |
| `guide` | How-to guides, tutorials, FAQs |

**`source_key` conventions (identifies the platform/outlet, not the content type):**

- News/blog outlet slug: `vnexpress`, `reuters`, `techcrunch`
- Review platform: `tripadvisor`, `booking`, `google_maps`
- Social/forum: `{platform}:{handle_or_id}` — `reddit:r/travel`, `facebook:pageId`, `tiktok:@user`
- Generic web: registrable domain — `example.com`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | `gen_random_uuid()` |
| doc_type | TEXT | NOT NULL — content type (`news`, `post`, `review`, `legal`, `comment`, `guide`, …) |
| source_key | TEXT | NOT NULL — stable id for the platform/source the item came from |
| source_name | TEXT | NOT NULL — human-readable source label |
| source_id | TEXT | NOT NULL — external item id (scoped to source, not a URL) |
| title | TEXT | |
| raw_content | TEXT | NOT NULL |
| metadata | JSONB | Default `{}`, type-specific fields (url, author, …) |
| embedding_status | TEXT | Default `pending` — `pending` \| `chunked` \| `failed` |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | Auto-updated via Drizzle `$onUpdate` on app updates |

**Indexes:**

| Index | Columns | Purpose |
|-------|---------|---------|
| `idx_documents_source` | UNIQUE `(doc_type, source_key, source_id)` | Dedup: same item from same source cannot be ingested twice |
| `idx_documents_doc_type` | `(doc_type)` | Filter by content type |
| `idx_documents_source_key` | `(doc_type, source_key)` | List documents from one platform/source (e.g. all posts from a channel) |
| `idx_documents_created_at` | `(created_at DESC)` | Recent-first feeds |
| `idx_documents_metadata` | GIN `metadata jsonb_path_ops` | Filter by metadata keys/values |
| `idx_documents_status` | `(embedding_status)` WHERE `<> 'chunked'` | Embedding job queue (pending/failed only) |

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
