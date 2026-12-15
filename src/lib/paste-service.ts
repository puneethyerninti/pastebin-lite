import crypto from "node:crypto";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { getDb, getPool } from "@/db";
import { ensureSchema } from "@/db/init";
import { pastes } from "@/db/schema";
import { pasteIdSchema } from "@/lib/validation";
import type { CreatePasteRequest, FetchPasteResponse } from "@/types/paste";

export function generatePasteId(): string {
  return crypto.randomBytes(9).toString("base64url");
}

export async function checkDatabaseHealth(): Promise<void> {
  await ensureSchema();
  const pool = getPool();
  await pool.query("SELECT 1");
}

export async function createPaste(
  input: CreatePasteRequest,
  logicalNow: Date,
): Promise<{ id: string }> {
  await ensureSchema();
  const db = getDb();

  const createdAt = new Date();
  const expiresAt =
    input.ttl_seconds !== undefined
      ? new Date(logicalNow.getTime() + input.ttl_seconds * 1000)
      : null;

  if (expiresAt !== null && Number.isNaN(expiresAt.getTime())) {
    throw new Error("Computed expiration timestamp is invalid.");
  }

  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const id = generatePasteId();
    try {
      const inserted = await db
        .insert(pastes)
        .values({
          id,
          content: input.content,
          createdAt,
          expiresAt,
          maxViews: input.max_views ?? null,
          viewCount: 0,
        })
        .returning({ id: pastes.id });

      const row = inserted[0];
      if (!row) {
        throw new Error("Failed to insert paste.");
      }
      return { id: row.id };
    } catch (error) {
      const pgCode =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : undefined;
      if (pgCode === "23505" && attempt < maxAttempts - 1) {
        continue;
      }
      throw error;
    }
  }

  throw new Error("Failed to allocate a unique paste ID.");
}

/**
 * Atomically checks availability (TTL + view limit) and increments view_count
 * in a single conditional PostgreSQL UPDATE ... RETURNING statement.
 * Prevents race conditions under concurrent requests.
 */
export async function consumePasteView(
  id: string,
  logicalNow: Date,
): Promise<FetchPasteResponse | null> {
  const parsedId = pasteIdSchema.safeParse(id);
  if (!parsedId.success) {
    return null;
  }

  await ensureSchema();
  const db = getDb();

  const updated = await db
    .update(pastes)
    .set({
      viewCount: sql`${pastes.viewCount} + 1`,
    })
    .where(
      and(
        eq(pastes.id, parsedId.data),
        or(isNull(pastes.expiresAt), gt(pastes.expiresAt, logicalNow)),
        or(isNull(pastes.maxViews), lt(pastes.viewCount, pastes.maxViews)),
      ),
    )
    .returning({
      content: pastes.content,
      expiresAt: pastes.expiresAt,
      maxViews: pastes.maxViews,
      viewCount: pastes.viewCount,
    });

  const row = updated[0];
  if (!row) {
    return null;
  }

  const remainingViews =
    row.maxViews !== null ? Math.max(0, row.maxViews - row.viewCount) : null;

  return {
    content: row.content,
    remaining_views: remainingViews,
    expires_at: row.expiresAt ? row.expiresAt.toISOString() : null,
  };
}
