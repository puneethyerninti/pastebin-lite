import { getPool } from "./index";

const SCHEMA_ADVISORY_LOCK_KEY = 84729103;

export const SCHEMA_DDL = `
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

interface GlobalInitState {
  __pastebinSchemaPromise?: Promise<void> | null;
  __pastebinSchemaUrl?: string;
}

const globalForInit = globalThis as unknown as GlobalInitState;

async function runSchemaInitialization(): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    // Use a transaction-scoped advisory lock so schema init works cleanly
    // over both Neon pooled (-pooler) and direct connections.
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [
      SCHEMA_ADVISORY_LOCK_KEY,
    ]);
    await client.query(SCHEMA_DDL);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function ensureSchema(): Promise<void> {
  const currentUrl = process.env.DATABASE_URL?.trim() ?? "";

  if (
    globalForInit.__pastebinSchemaPromise &&
    globalForInit.__pastebinSchemaUrl === currentUrl
  ) {
    return globalForInit.__pastebinSchemaPromise;
  }

  const initPromise = runSchemaInitialization().catch((err) => {
    if (globalForInit.__pastebinSchemaPromise === initPromise) {
      globalForInit.__pastebinSchemaPromise = null;
    }
    throw err;
  });

  globalForInit.__pastebinSchemaPromise = initPromise;
  globalForInit.__pastebinSchemaUrl = currentUrl;

  return initPromise;
}

export function resetSchemaInitializationState(): void {
  globalForInit.__pastebinSchemaPromise = null;
  globalForInit.__pastebinSchemaUrl = undefined;
}
