# Pastebin Lite

Pastebin Lite is a minimalist, production-ready text-sharing web application built with Next.js (App Router), TypeScript, Tailwind CSS, Drizzle ORM, and PostgreSQL (Neon). Users can create pastes with optional time-based expiration (TTL) and maximum view-count limits, receive a unique shareable URL, and view pastes safely in the browser or via JSON API.

---

## Features

- **Arbitrary Text Pastes**: Preserves whitespace, indentation, tabs, and line breaks verbatim without trimming or modification.
- **Time-Based Expiration (TTL)**: Optional `ttl_seconds` (`>= 1`) expires pastes at the exact configured UTC timestamp.
- **View-Count Limits**: Optional `max_views` (`>= 1`) restricts the total number of retrievals.
- **Combined Constraints**: Supports TTL and view-count limits together; whichever constraint triggers first renders the paste unavailable (`404`).
- **Atomic Concurrency Control**: View consumption uses a single conditional PostgreSQL `UPDATE ... RETURNING` statement so concurrent requests cannot exceed `max_views` or produce negative remaining views.
- **Safe HTML Rendering**: Browser paste views render server-side inside escaped React JSX `<pre><code>` blocks—user-supplied HTML or `<script>` payloads are never executed.
- **Deterministic Time Testing**: Supports `TEST_MODE=1` and the `x-test-now-ms` request header for deterministic expiry verification.
- **Zero-Touch Schema Initialization**: Automatically creates the `pastes` table and indexes idempotently during build (when `DATABASE_URL` is present) and on first cold-start database access using PostgreSQL advisory locks.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router) |
| Language | TypeScript (strict mode) |
| UI | React 19, Tailwind CSS |
| Validation | Zod |
| Database | PostgreSQL (Neon PostgreSQL in production) |
| ORM / Migrations | Drizzle ORM (`drizzle-orm/node-postgres`) + `pg` + `drizzle-kit` |
| Testing | Vitest |
| Deployment | Vercel |

---

## Prerequisites

- **Node.js** 20+ (tested on Node.js 22)
- **npm** 10+
- **PostgreSQL** database (a [Neon](https://neon.tech) serverless PostgreSQL database or a local PostgreSQL instance)

---

## Local Installation

```bash
git clone <your-repository-url>
cd paste_bin_lite
npm install
```

Copy the environment template and configure your database connection string:

```bash
cp .env.example .env.local
```

Edit `.env.local` and set `DATABASE_URL` to your Neon or local PostgreSQL connection string.

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | PostgreSQL connection string (e.g. `postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require`). Never commit real credentials. |
| `TEST_MODE` | No | Set to `"1"` to enable deterministic expiry testing via the `x-test-now-ms` request header. Defaults to disabled (`"0"`). |
| `NEXT_PUBLIC_APP_URL` | No | Optional fallback public origin URL used only if incoming request host headers are absent. |

---

## Database Configuration

Pastebin Lite uses **PostgreSQL** (hosted on **Neon PostgreSQL** in production) via `pg.Pool` (`node-postgres`) with `@vercel/functions` (`attachDatabasePool`), `@neon/env` (`parseEnv` wired to `neon.ts`), and **Drizzle ORM** (`src/db/index.ts`).

- **Serverless Connection Pooling**: Configured with conservative pool limits (`max: 5`, `idleTimeoutMillis: 10000`, `connectionTimeoutMillis: 5000`, `statement_timeout: 5000`) compatible with Vercel serverless functions and Neon's pooled connection endpoint (`-pooler`).
- **Pooled vs Direct URLs**: Runtime application queries use `DATABASE_URL` (pooled), while build-time schema verification (`scripts/ensure-db.mjs`) and Drizzle Kit (`drizzle.config.ts`) prefer `DATABASE_URL_UNPOOLED` (direct) when set.
- **TLS/SSL**: Automatically enforces verified TLS when connecting to `.neon.tech` hosts (unless `sslmode=disable` is explicitly set).
- **No In-Memory State**: All paste records and view counters are stored exclusively in PostgreSQL.

---

## Database Schema & Migration Strategy

Schema definition lives in `src/db/schema.ts`, with SQL migrations generated under `drizzle/`.

### `pastes` Table

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `varchar(32)` | `PRIMARY KEY` |
| `content` | `text` | `NOT NULL`, `CHECK (char_length(content) > 0)` |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` |
| `expires_at` | `timestamptz` | Nullable, indexed (`pastes_expires_at_idx`) |
| `max_views` | `integer` | Nullable, `CHECK (max_views IS NULL OR max_views >= 1)` |
| `view_count` | `integer` | `NOT NULL`, `DEFAULT 0`, `CHECK (view_count >= 0)`, `CHECK (max_views IS NULL OR view_count <= max_views)` |

### Automatic Initialization & Migrations

The deployed application requires **no manual database migrations or shell access**:

1. **Build-time (`npm run build`)**: Runs `node scripts/ensure-db.mjs` before `next build`. If `DATABASE_URL` is configured at build time, it acquires a PostgreSQL advisory lock and idempotently creates the `pastes` table, constraints, and index. If `DATABASE_URL` is absent during an offline build, it exits cleanly so the build succeeds.
2. **Runtime cold-start (`ensureSchema()` in `src/db/init.ts`)**: On first database access in any serverless instance, `ensureSchema()` acquires `pg_advisory_lock(84729103)` and runs `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`, caching initialization per process and automatically retrying if an earlier attempt failed.
3. **Standard Drizzle CLI**: You can also generate or apply Drizzle migrations manually during development with `npm run db:generate`, `npm run db:migrate`, or `npm run db:push`.

---

## Development, Build, and Start Commands

```bash
# Start local development server (default port 3000)
npm run dev

# Type-check TypeScript
npm run typecheck

# Run ESLint
npm run lint

# Build for production (runs build-time DB check if DATABASE_URL is set, then next build)
npm run build

# Start production server
npm run start
```

---

## API Documentation

### 1. Health Check

`GET /api/healthz`

Verifies application health and live PostgreSQL connectivity.

**Response (`200 OK`)**:

```json
{
  "ok": true
}
```

**Response when database is unavailable (`503 Service Unavailable`)**:

```json
{
  "ok": false,
  "error": "Database unavailable"
}
```

---

### 2. Create Paste

`POST /api/pastes`

**Request Body**:

```json
{
  "content": "Hello World",
  "ttl_seconds": 60,
  "max_views": 5
}
```

- `content` *(required)*: non-empty string (whitespace preserved verbatim).
- `ttl_seconds` *(optional)*: integer `>= 1`.
- `max_views` *(optional)*: integer `>= 1`.

**Response (`201 Created`)**:

```json
{
  "id": "aB3dE7gH9jK2",
  "url": "https://your-app.vercel.app/p/aB3dE7gH9jK2"
}
```

**Error Response (`400 Bad Request`)**:

```json
{
  "error": "content must be a non-empty string"
}
```

---

### 3. Retrieve Paste (API)

`GET /api/pastes/:id`

Atomically verifies availability and counts the request as one view.

**Response (`200 OK`)**:

```json
{
  "content": "Hello World",
  "remaining_views": 4,
  "expires_at": "2026-12-15T14:00:00.000Z"
}
```

- `remaining_views` is `null` if `max_views` was not set.
- `expires_at` is `null` if `ttl_seconds` was not set.

**Unavailable Response (`404 Not Found`)** (missing ID, expired TTL, or exhausted `max_views`):

```json
{
  "error": "Paste not found or unavailable"
}
```

---

### 4. Browser Paste Viewer (HTML)

`GET /p/:id`

- Returns HTTP `200` with server-rendered HTML displaying the paste content safely inside `<pre><code>`.
- Returns HTTP `404` when the paste does not exist, has expired, or has reached its view limit.

---

## Testing Instructions

Run the automated Vitest test suite:

```bash
npm test
```

To also run the PostgreSQL integration and concurrency tests (`tests/integration/postgres.integration.test.ts`), ensure `DATABASE_URL` points to a PostgreSQL test database:

```bash
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE" npm test
```

---

## Deployment Instructions (Vercel + Neon)

1. **Create a Neon PostgreSQL database** at [neon.tech](https://neon.tech) and copy the pooled connection string (`?sslmode=require`).
2. **Push the repository to GitHub** and import it into [Vercel](https://vercel.com).
3. **Configure Environment Variables** in Vercel Project Settings -> Environment Variables:
   - `DATABASE_URL`: your Neon PostgreSQL connection string.
   - `TEST_MODE`: `"1"` (if automated deterministic time grading is enabled) or `"0"`.
4. **Deploy**: Vercel runs `npm install` and `npm run build` automatically. Both build-time initialization and cold-start `ensureSchema()` ensure the database schema is ready without manual shell access.
5. **Verify** the deployed endpoints:
   - `GET https://<your-domain>/api/healthz` -> `200 {"ok":true}`
   - `POST https://<your-domain>/api/pastes` -> `201` with `url` pointing to `https://<your-domain>/p/<id>`
   - `GET https://<your-domain>/api/pastes/<id>` and `GET https://<your-domain>/p/<id>`

---

## Important Technical Decisions

1. **PostgreSQL (Neon) + Drizzle ORM over In-Memory Storage**: Serverless functions on Vercel do not share process memory across invocations or instances. PostgreSQL provides durable, ACID-compliant persistence across cold starts and scaling events.
2. **Atomic Conditional `UPDATE ... RETURNING` for Concurrency**: Rather than performing a read-then-write check in application code (which allows race conditions under concurrent load), `consumePasteView` executes a single PostgreSQL `UPDATE pastes SET view_count = view_count + 1 WHERE id = $1 AND (expires_at IS NULL OR expires_at > $2) AND (max_views IS NULL OR view_count < max_views) RETURNING ...`. Under PostgreSQL `READ COMMITTED` row locking, concurrent transactions serialize on the target row and re-evaluate the `WHERE` predicate after commit, guaranteeing `view_count` never exceeds `max_views` and `remaining_views` is never negative. Database `CHECK` constraints enforce this invariant at the storage layer as defense-in-depth.
3. **Server-Side Rendering for `/p/:id` Without Client Prefetch Burning**: The `/p/:id` route is a dynamic Server Component (`force-dynamic`) that reads the paste once on the server instead of fetching `/api/pastes/:id` from a client `useEffect`, preventing React StrictMode double-fetches and ensuring unavailable pastes return a true HTTP `404` status. On the Home creation result card, the "Open Paste" link uses a standard `<a>` element rather than Next.js `<Link>` so background route prefetching does not prematurely consume a paste's view count.
4. **Separated Logical Time (`TEST_MODE=1`)**: When `TEST_MODE=1`, `x-test-now-ms` is parsed and strictly validated as a safe integer millisecond timestamp for expiration comparisons only. Actual database audit timestamps (`created_at`) remain grounded in real system time.
5. **Dynamic Request Origin Resolution**: Returned shareable URLs derive their scheme and host from `x-forwarded-proto` / `x-forwarded-host` / `host` headers, avoiding hardcoded `localhost` or static production domains.
