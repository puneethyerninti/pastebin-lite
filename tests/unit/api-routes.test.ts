import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreatePasteRequest, FetchPasteResponse } from "@/types/paste";

interface StoredPaste {
  id: string;
  content: string;
  createdAt: Date;
  expiresAt: Date | null;
  maxViews: number | null;
  viewCount: number;
}

const mockState = vi.hoisted(() => ({
  healthy: true,
  pastes: new Map<string, StoredPaste>(),
  counter: 0,
}));

vi.mock("@/lib/paste-service", () => ({
  checkDatabaseHealth: vi.fn(async () => {
    if (!mockState.healthy) {
      throw new Error("Connection refused postgres://secret@db.internal/app");
    }
  }),
  createPaste: vi.fn(async (input: CreatePasteRequest, logicalNow: Date) => {
    if (!mockState.healthy) {
      throw new Error("Database write failed");
    }
    mockState.counter += 1;
    const id = `paste_${mockState.counter}`;
    const expiresAt =
      input.ttl_seconds !== undefined
        ? new Date(logicalNow.getTime() + input.ttl_seconds * 1000)
        : null;
    mockState.pastes.set(id, {
      id,
      content: input.content,
      createdAt: new Date(),
      expiresAt,
      maxViews: input.max_views ?? null,
      viewCount: 0,
    });
    return { id };
  }),
  consumePasteView: vi.fn(
    async (id: string, logicalNow: Date): Promise<FetchPasteResponse | null> => {
      if (!mockState.healthy) {
        throw new Error("Database read failed");
      }
      const row = mockState.pastes.get(id);
      if (!row) return null;
      if (row.expiresAt !== null && row.expiresAt.getTime() <= logicalNow.getTime()) {
        return null;
      }
      if (row.maxViews !== null && row.viewCount >= row.maxViews) {
        return null;
      }
      // Simulate atomic single-row increment before yielding
      row.viewCount += 1;
      return {
        content: row.content,
        remaining_views:
          row.maxViews !== null ? Math.max(0, row.maxViews - row.viewCount) : null,
        expires_at: row.expiresAt ? row.expiresAt.toISOString() : null,
      };
    },
  ),
}));

import { GET as getHealth } from "@/app/api/healthz/route";
import { POST as postPaste } from "@/app/api/pastes/route";
import { GET as getPaste } from "@/app/api/pastes/[id]/route";

function makeJsonRequest(
  body: unknown,
  headers: Record<string, string> = {},
  url = "https://pastebin-demo.vercel.app/api/pastes",
): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function makeGetRequest(
  id: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`https://pastebin-demo.vercel.app/api/pastes/${id}`, {
    method: "GET",
    headers,
  });
}

describe("API Route Handlers", () => {
  const originalTestMode = process.env.TEST_MODE;

  beforeEach(() => {
    mockState.healthy = true;
    mockState.pastes.clear();
    mockState.counter = 0;
    process.env.TEST_MODE = "1";
  });

  afterEach(() => {
    if (originalTestMode === undefined) {
      delete process.env.TEST_MODE;
    } else {
      process.env.TEST_MODE = originalTestMode;
    }
  });

  describe("GET /api/healthz", () => {
    it("returns 200 and { ok: true } when database is healthy", async () => {
      const res = await getHealth();
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(await res.json()).toEqual({ ok: true });
    });

    it("returns 503 JSON without leaking internals when database is unavailable", async () => {
      mockState.healthy = false;
      const res = await getHealth();
      expect(res.status).toBe(503);
      expect(res.headers.get("content-type")).toContain("application/json");
      const data = await res.json();
      expect(data).toEqual({ ok: false, error: "Database unavailable" });
      expect(JSON.stringify(data)).not.toContain("secret");
    });
  });

  describe("POST /api/pastes", () => {
    it("creates a paste and returns id + dynamic origin url", async () => {
      const req = makeJsonRequest(
        { content: "  Hello\nWorld  ", ttl_seconds: 60, max_views: 5 },
        {
          "x-forwarded-host": "my-deploy.vercel.app",
          "x-forwarded-proto": "https",
        },
      );

      const res = await postPaste(req);
      expect(res.status).toBe(201);
      expect(res.headers.get("content-type")).toContain("application/json");
      const data = await res.json();
      expect(data.id).toBeTruthy();
      expect(data.url).toBe(`https://my-deploy.vercel.app/p/${data.id}`);
    });

    it("creates unique IDs across multiple pastes", async () => {
      const ids = new Set<string>();
      for (let i = 0; i < 20; i += 1) {
        const res = await postPaste(makeJsonRequest({ content: `item-${i}` }));
        expect(res.status).toBe(201);
        const data = await res.json();
        ids.add(data.id);
      }
      expect(ids.size).toBe(20);
    });

    it("rejects empty content, missing content, invalid ttl/max_views, and malformed JSON", async () => {
      const badBodies: unknown[] = [
        "{not-json",
        "[]",
        '"just a string"',
        {},
        { content: "" },
        { content: 123 },
        { content: "ok", ttl_seconds: 0 },
        { content: "ok", ttl_seconds: -10 },
        { content: "ok", ttl_seconds: 1.5 },
        { content: "ok", ttl_seconds: "60" },
        { content: "ok", max_views: 0 },
        { content: "ok", max_views: -1 },
        { content: "ok", max_views: 2.5 },
        { content: "ok", max_views: null },
      ];

      for (const bad of badBodies) {
        const res = await postPaste(makeJsonRequest(bad));
        expect(res.status).toBe(400);
        expect(res.headers.get("content-type")).toContain("application/json");
        const data = await res.json();
        expect(typeof data.error).toBe("string");
      }
    });
  });

  describe("GET /api/pastes/:id - retrieval, view limits, TTL & combined constraints", () => {
    it("returns 404 JSON for missing paste", async () => {
      const res = await getPaste(makeGetRequest("missing-id"), {
        params: Promise.resolve({ id: "missing-id" }),
      });
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(await res.json()).toHaveProperty("error");
    });

    it("serves unlimited pastes repeatedly with null remaining_views and expires_at", async () => {
      const createRes = await postPaste(
        makeJsonRequest({ content: "  preserved\ncontent  " }),
      );
      const { id } = await createRes.json();

      for (let i = 0; i < 3; i += 1) {
        const res = await getPaste(makeGetRequest(id), {
          params: Promise.resolve({ id }),
        });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({
          content: "  preserved\ncontent  ",
          remaining_views: null,
          expires_at: null,
        });
      }
    });

    it("enforces max_views = 1 (first 200, second 404)", async () => {
      const createRes = await postPaste(
        makeJsonRequest({ content: "one-time", max_views: 1 }),
      );
      const { id } = await createRes.json();

      const first = await getPaste(makeGetRequest(id), {
        params: Promise.resolve({ id }),
      });
      expect(first.status).toBe(200);
      expect(await first.json()).toEqual({
        content: "one-time",
        remaining_views: 0,
        expires_at: null,
      });

      const second = await getPaste(makeGetRequest(id), {
        params: Promise.resolve({ id }),
      });
      expect(second.status).toBe(404);
      expect(second.headers.get("content-type")).toContain("application/json");
    });

    it("enforces max_views = 2 (two 200s, third 404)", async () => {
      const createRes = await postPaste(
        makeJsonRequest({ content: "two-views", max_views: 2 }),
      );
      const { id } = await createRes.json();

      const r1 = await getPaste(makeGetRequest(id), {
        params: Promise.resolve({ id }),
      });
      expect(r1.status).toBe(200);
      expect((await r1.json()).remaining_views).toBe(1);

      const r2 = await getPaste(makeGetRequest(id), {
        params: Promise.resolve({ id }),
      });
      expect(r2.status).toBe(200);
      expect((await r2.json()).remaining_views).toBe(0);

      const r3 = await getPaste(makeGetRequest(id), {
        params: Promise.resolve({ id }),
      });
      expect(r3.status).toBe(404);
    });

    it("enforces deterministic TTL via x-test-now-ms before, at, and after expiry", async () => {
      const baseMs = 1_767_225_600_000;
      const createRes = await postPaste(
        makeJsonRequest(
          { content: "ttl-paste", ttl_seconds: 60 },
          { "x-test-now-ms": String(baseMs) },
        ),
      );
      const { id } = await createRes.json();

      const beforeExpiry = await getPaste(
        makeGetRequest(id, { "x-test-now-ms": String(baseMs + 59_999) }),
        { params: Promise.resolve({ id }) },
      );
      expect(beforeExpiry.status).toBe(200);
      expect(await beforeExpiry.json()).toEqual({
        content: "ttl-paste",
        remaining_views: null,
        expires_at: new Date(baseMs + 60_000).toISOString(),
      });

      const exactExpiry = await getPaste(
        makeGetRequest(id, { "x-test-now-ms": String(baseMs + 60_000) }),
        { params: Promise.resolve({ id }) },
      );
      expect(exactExpiry.status).toBe(404);

      const afterExpiry = await getPaste(
        makeGetRequest(id, { "x-test-now-ms": String(baseMs + 120_000) }),
        { params: Promise.resolve({ id }) },
      );
      expect(afterExpiry.status).toBe(404);
    });

    it("rejects malformed x-test-now-ms with 400 when TEST_MODE=1", async () => {
      const res = await getPaste(
        makeGetRequest("any-id", { "x-test-now-ms": "not-a-timestamp" }),
        { params: Promise.resolve({ id: "any-id" }) },
      );
      expect(res.status).toBe(400);
      expect(res.headers.get("content-type")).toContain("application/json");
    });

    it("triggers unavailability on whichever combined constraint hits first (TTL first)", async () => {
      const baseMs = 1_767_225_600_000;
      const createRes = await postPaste(
        makeJsonRequest(
          { content: "combo-ttl-first", ttl_seconds: 30, max_views: 5 },
          { "x-test-now-ms": String(baseMs) },
        ),
      );
      const { id } = await createRes.json();

      const first = await getPaste(
        makeGetRequest(id, { "x-test-now-ms": String(baseMs + 10_000) }),
        { params: Promise.resolve({ id }) },
      );
      expect(first.status).toBe(200);
      expect((await first.json()).remaining_views).toBe(4);

      const expired = await getPaste(
        makeGetRequest(id, { "x-test-now-ms": String(baseMs + 30_000) }),
        { params: Promise.resolve({ id }) },
      );
      expect(expired.status).toBe(404);
    });

    it("triggers unavailability on whichever combined constraint hits first (views first)", async () => {
      const baseMs = 1_767_225_600_000;
      const createRes = await postPaste(
        makeJsonRequest(
          { content: "combo-views-first", ttl_seconds: 3600, max_views: 1 },
          { "x-test-now-ms": String(baseMs) },
        ),
      );
      const { id } = await createRes.json();

      const first = await getPaste(
        makeGetRequest(id, { "x-test-now-ms": String(baseMs + 1_000) }),
        { params: Promise.resolve({ id }) },
      );
      expect(first.status).toBe(200);
      expect((await first.json()).remaining_views).toBe(0);

      const second = await getPaste(
        makeGetRequest(id, { "x-test-now-ms": String(baseMs + 2_000) }),
        { params: Promise.resolve({ id }) },
      );
      expect(second.status).toBe(404);
    });

    it("prevents over-serving or negative remaining_views under concurrent requests", async () => {
      const createRes = await postPaste(
        makeJsonRequest({ content: "concurrent", max_views: 3 }),
      );
      const { id } = await createRes.json();

      const responses = await Promise.all(
        Array.from({ length: 12 }, () =>
          getPaste(makeGetRequest(id), { params: Promise.resolve({ id }) }),
        ),
      );

      const okResponses = responses.filter((r) => r.status === 200);
      const notFoundResponses = responses.filter((r) => r.status === 404);

      expect(okResponses).toHaveLength(3);
      expect(notFoundResponses).toHaveLength(9);

      const payloads = await Promise.all(okResponses.map((r) => r.json()));
      const remaining = payloads
        .map((p) => p.remaining_views as number)
        .sort((a, b) => a - b);
      expect(remaining).toEqual([0, 1, 2]);
      expect(remaining.every((n) => n >= 0)).toBe(true);
    });
  });
});
