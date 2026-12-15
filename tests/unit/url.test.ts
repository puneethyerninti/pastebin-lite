import { describe, expect, it } from "vitest";
import { getRequestOrigin } from "@/lib/url";

describe("getRequestOrigin", () => {
  it("uses x-forwarded-host and x-forwarded-proto when present", () => {
    const headers = new Headers({
      "x-forwarded-host": "my-app.vercel.app, internal.proxy",
      "x-forwarded-proto": "https, http",
      host: "internal:3000",
    });

    expect(getRequestOrigin(headers, "http://internal:3000/api/pastes")).toBe(
      "https://my-app.vercel.app",
    );
  });

  it("falls back to host header and request protocol", () => {
    const headers = new Headers({
      host: "preview.example.com",
    });

    expect(
      getRequestOrigin(headers, "https://preview.example.com/api/pastes"),
    ).toBe("https://preview.example.com");
  });

  it("falls back to request URL origin when host headers are absent", () => {
    const headers = new Headers();
    expect(getRequestOrigin(headers, "https://example.org/api/pastes")).toBe(
      "https://example.org",
    );
  });
});
