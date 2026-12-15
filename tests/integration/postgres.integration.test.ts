import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { closePool, getPool } from "@/db";
import { ensureSchema } from "@/db/init";
import { GET as getHealth } from "@/app/api/healthz/route";
import { POST as postPaste } from "@/app/api/pastes/route";
import { GET as getPaste } from "@/app/api/pastes/[id]/route";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

describe.skipIf(!hasDatabaseUrl)(
  "PostgreSQL Integration & Concurrency Tests",
  () => {
    const createdIds: string[] = [];
    const originalTestMode = process.env.TEST_MODE;

    beforeAll(async () => {
      process.env.TEST_MODE = "1";
      await ensureSchema();
    });

    afterAll(async () => {
      if (createdIds.length > 0) {
        const pool = getPool();
        await pool.query("DELETE FROM pastes WHERE id = ANY($1)", [createdIds]);
      }
      await closePool();
      if (originalTestMode === undefined) {
        delete process.env.TEST_MODE;
      } else {
        process.env.TEST_MODE = originalTestMode;
      }
    });

    it("passes /api/healthz against real PostgreSQL", async () => {
      const res = await getHealth();
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    });

    it("enforces atomic max_views = 1 under concurrent PostgreSQL requests", async () => {
      const createRes = await postPaste(
        new NextRequest("https://example.vercel.app/api/pastes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: "atomic-1", max_views: 1 }),
        }),
      );
      expect(createRes.status).toBe(201);
      const { id } = (await createRes.json()) as { id: string };
      createdIds.push(id);

      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          getPaste(
            new NextRequest(`https://example.vercel.app/api/pastes/${id}`, {
              method: "GET",
            }),
            { params: Promise.resolve({ id }) },
          ),
        ),
      );

      const ok = results.filter((r) => r.status === 200);
      const missing = results.filter((r) => r.status === 404);
      expect(ok).toHaveLength(1);
      expect(missing).toHaveLength(9);
      const payload = await ok[0]!.json();
      expect(payload.remaining_views).toBe(0);
    });

    it("enforces atomic max_views = 3 and deterministic TTL in PostgreSQL", async () => {
      const baseMs = Date.now();
      const createRes = await postPaste(
        new NextRequest("https://example.vercel.app/api/pastes", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-test-now-ms": String(baseMs),
          },
          body: JSON.stringify({
            content: "db-combo",
            ttl_seconds: 120,
            max_views: 3,
          }),
        }),
      );
      expect(createRes.status).toBe(201);
      const { id } = (await createRes.json()) as { id: string };
      createdIds.push(id);

      const concurrent = await Promise.all(
        Array.from({ length: 8 }, () =>
          getPaste(
            new NextRequest(`https://example.vercel.app/api/pastes/${id}`, {
              method: "GET",
              headers: { "x-test-now-ms": String(baseMs + 10_000) },
            }),
            { params: Promise.resolve({ id }) },
          ),
        ),
      );

      expect(concurrent.filter((r) => r.status === 200)).toHaveLength(3);
      expect(concurrent.filter((r) => r.status === 404)).toHaveLength(5);
    });
  },
);
