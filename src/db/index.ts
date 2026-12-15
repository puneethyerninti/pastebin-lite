import { parseEnv } from "@neon/env";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import neonConfig from "../../neon";
import * as schema from "./schema";

type DbInstance = NodePgDatabase<typeof schema>;

interface GlobalDbState {
  __pastebinPool?: Pool;
  __pastebinPoolUrl?: string;
  __pastebinDb?: DbInstance;
}

const globalForDb = globalThis as unknown as GlobalDbState;

function normalizeConnectionString(raw: string): string {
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

export function getDatabaseUrl(): string {
  const { postgres } = parseEnv(neonConfig, ["DATABASE_URL"]);
  const url = normalizeConnectionString(postgres.databaseUrl);
  if (!/^postgres(?:ql)?:\/\/\S+$/i.test(url)) {
    throw new Error("DATABASE_URL must use postgres:// or postgresql:// protocol.");
  }
  return url;
}

function buildPoolConfig(connectionString: string): PoolConfig {
  let isNeonHost = /\.neon\.tech(?:[:/?#]|$)/i.test(connectionString);
  let sslMode: string | null = null;
  try {
    const parsed = new URL(connectionString);
    isNeonHost = parsed.hostname.endsWith(".neon.tech");
    sslMode = parsed.searchParams.get("sslmode");
  } catch {
    // Allow Postgres URIs whose passwords contain characters unaccepted by WHATWG URL
  }

  const config: PoolConfig = {
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000,
    statement_timeout: 10_000,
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
  attachDatabasePool(pool);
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
