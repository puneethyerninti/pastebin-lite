import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PasteViewer } from "@/components/PasteViewer";

describe("PasteViewer HTML safety", () => {
  it("escapes script tags and event handlers as safe text", () => {
    const xssPayload =
      '<script>alert("xss")</script>\n<img src="x" onerror="alert(1)" />';

    const html = renderToStaticMarkup(
      React.createElement(PasteViewer, {
        pasteId: "test123",
        paste: {
          content: xssPayload,
          remaining_views: 2,
          expires_at: "2026-12-31T00:00:00.000Z",
        },
      }),
    );

    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img ");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;img ");
  });

  it("renders whitespace and newlines intact inside pre/code", () => {
    const text = "line 1\n  indented\n\tTabbed";
    const html = renderToStaticMarkup(
      React.createElement(PasteViewer, {
        pasteId: "ws123",
        paste: {
          content: text,
          remaining_views: null,
          expires_at: null,
        },
      }),
    );

    expect(html).toContain("<pre");
    expect(html).toContain("line 1\n  indented\n\tTabbed");
    expect(html).toContain("Unlimited");
    expect(html).toContain("Never");
  });
});
