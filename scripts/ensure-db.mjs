import { Pool } from "pg";

const SCHEMA_ADVISORY_LOCK_KEY = 84729103;

const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS pastes (
  id varchar(32) PRIMARY KEY,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  max_views integer,
  view_count integer NOT NULL DEFAULT 0,
  CONSTRAINT pastes_content_non_empty CHECK (char_length(content) > 0),
  CONSTRAINT pastes_max_views_positive CHECK (max_views IS NULL OR max_views >= 1),
  CONSTRAINT pastes_view_count_non_negative CHECK (view_count >= 0),
  CONSTRAINT pastes_view_count_within_max CHECK (max_views IS NULL OR view_count <= max_views)
);

CREATE INDEX IF NOT EXISTS pastes_expires_at_idx ON pastes (expires_at);
`;

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.log(
      "[db-init] DATABASE_URL is not set; skipping build-time schema check (runtime auto-init remains active).",
    );
    return;
  }

  const parsed = new URL(databaseUrl);
  const isNeonHost = parsed.hostname.endsWith(".neon.tech");
  const sslMode = parsed.searchParams.get("sslmode");

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    connectionTimeoutMillis: 10_000,
    statement_timeout: 10_000,
    ...(isNeonHost && sslMode !== "disable"
      ? { ssl: { rejectUnauthorized: true } }
      : {}),
  });

  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [SCHEMA_ADVISORY_LOCK_KEY]);
    try {
      await client.query(SCHEMA_DDL);
      console.log("[db-init] PostgreSQL schema verified.");
    } finally {
      await client
        .query("SELECT pg_advisory_unlock($1)", [SCHEMA_ADVISORY_LOCK_KEY])
        .catch(() => undefined);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("[db-init] Failed to initialize database schema:", error);
  process.exit(1);
});
