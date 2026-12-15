import fs from "node:fs";
import path from "node:path";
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

function loadEnvFileIfPresent(filename) {
  const filePath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    if (process.env[key] !== undefined) continue;
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function normalizeConnectionString(raw) {
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (value.startsWith("psql ")) {
    value = value.slice(5).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).trim();
    }
  }
  return value;
}

async function main() {
  loadEnvFileIfPresent(".env.local");
  loadEnvFileIfPresent(".env");

  // Prefer direct (unpooled) connection for schema DDL/migrations when available.
  const rawDatabaseUrl =
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.DATABASE_URL?.trim();

  if (!rawDatabaseUrl) {
    console.log(
      "[db-init] DATABASE_URL is not set; skipping build-time schema check (runtime auto-init remains active).",
    );
    return;
  }

  const databaseUrl = normalizeConnectionString(rawDatabaseUrl);

  if (!/^postgres(?:ql)?:\/\/\S+$/i.test(databaseUrl)) {
    console.error(
      `[db-init] Invalid DATABASE_URL format (hasSpaces=${/\s/.test(databaseUrl)}, startsWithPostgres=${/^postgres(ql)?:\/\//i.test(databaseUrl)}). Paste only the raw postgresql://... URI into Vercel Environment Variables without quotes, variable name prefix, or 'psql'.`,
    );
    process.exit(1);
  }

  let isNeonHost = /\.neon\.tech(?:[:/?#]|$)/i.test(databaseUrl);
  let sslMode = null;
  try {
    const parsed = new URL(databaseUrl);
    isNeonHost = parsed.hostname.endsWith(".neon.tech");
    sslMode = parsed.searchParams.get("sslmode");
  } catch {
    // Allow Postgres URIs whose passwords contain characters unaccepted by WHATWG URL
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    connectionTimeoutMillis: 15_000,
    statement_timeout: 15_000,
    ...(isNeonHost && sslMode !== "disable"
      ? { ssl: { rejectUnauthorized: true } }
      : {}),
  });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [
      SCHEMA_ADVISORY_LOCK_KEY,
    ]);
    await client.query(SCHEMA_DDL);
    await client.query("COMMIT");
    console.log("[db-init] PostgreSQL schema verified.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("[db-init] Failed to initialize database schema:", error);
  process.exit(1);
});
