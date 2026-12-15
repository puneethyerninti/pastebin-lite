import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pageMocks = vi.hoisted(() => ({
  headersMap: new Headers(),
  consumePasteView: vi.fn(),
  notFound: vi.fn(() => {
    const err = new Error("NEXT_NOT_FOUND");
    throw err;
  }),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => pageMocks.headersMap),
}));

vi.mock("next/navigation", () => ({
  notFound: pageMocks.notFound,
}));

vi.mock("@/lib/paste-service", () => ({
  consumePasteView: pageMocks.consumePasteView,
}));

import PastePage from "@/app/p/[id]/page";

describe("GET /p/:id Server Component", () => {
  beforeEach(() => {
    pageMocks.headersMap = new Headers();
    pageMocks.consumePasteView.mockReset();
    pageMocks.notFound.mockClear();
  });

  it("renders safely escaped HTML when paste is available", async () => {
    pageMocks.consumePasteView.mockResolvedValue({
      content: '<script>alert("xss")</script>\nHello   World',
      remaining_views: 1,
      expires_at: null,
    });

    const element = await PastePage({
      params: Promise.resolve({ id: "abc123" }),
    });
    const html = renderToStaticMarkup(element);

    expect(pageMocks.consumePasteView).toHaveBeenCalledTimes(1);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    expect(html).toContain("Hello   World");
  });

  it("invokes notFound() (HTTP 404) when paste is unavailable", async () => {
    pageMocks.consumePasteView.mockResolvedValue(null);

    await expect(
      PastePage({ params: Promise.resolve({ id: "missing" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(pageMocks.notFound).toHaveBeenCalledTimes(1);
  });
});
