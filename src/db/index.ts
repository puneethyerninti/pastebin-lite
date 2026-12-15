import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema";

type DbInstance = NodePgDatabase<typeof schema>;

interface GlobalDbState {
  __pastebinPool?: Pool;
  __pastebinPoolUrl?: string;
  __pastebinDb?: DbInstance;
}

const globalForDb = globalThis as unknown as GlobalDbState;

export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not configured.");
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL.");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use postgres:// or postgresql:// protocol.");
  }
  return url;
}

function buildPoolConfig(connectionString: string): PoolConfig {
  const parsed = new URL(connectionString);
  const sslMode = parsed.searchParams.get("sslmode");
  const isNeonHost = parsed.hostname.endsWith(".neon.tech");

  const config: PoolConfig = {
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 5_000,
  };

  if (isNeonHost && sslMode !== "disable") {
    config.ssl = { rejectUnauthorized: true };
  }

  return config;
}

export function getPool(): Pool {
  const url = getDatabaseUrl();

  if (globalForDb.__pastebinPool && globalForDb.__pastebinPoolUrl === url) {
    return globalForDb.__pastebinPool;
  }

  if (globalForDb.__pastebinPool && globalForDb.__pastebinPoolUrl !== url) {
    const oldPool = globalForDb.__pastebinPool;
    globalForDb.__pastebinPool = undefined;
    globalForDb.__pastebinDb = undefined;
    globalForDb.__pastebinPoolUrl = undefined;
    void oldPool.end().catch(() => undefined);
  }

  const pool = new Pool(buildPoolConfig(url));
  globalForDb.__pastebinPool = pool;
  globalForDb.__pastebinPoolUrl = url;
  return pool;
}

export function getDb(): DbInstance {
  const pool = getPool();
  if (!globalForDb.__pastebinDb) {
    globalForDb.__pastebinDb = drizzle(pool, { schema });
  }
  return globalForDb.__pastebinDb;
}

export async function closePool(): Promise<void> {
  const pool = globalForDb.__pastebinPool;
  globalForDb.__pastebinPool = undefined;
  globalForDb.__pastebinPoolUrl = undefined;
  globalForDb.__pastebinDb = undefined;
  if (pool) {
    await pool.end();
  }
}
