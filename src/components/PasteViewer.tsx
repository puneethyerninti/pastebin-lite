"use client";

import { useState } from "react";
import Link from "next/link";
import type { FetchPasteResponse } from "@/types/paste";

interface PasteViewerProps {
  pasteId: string;
  paste: FetchPasteResponse;
}

export function PasteViewer({ pasteId, paste }: PasteViewerProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyContent() {
    try {
      await navigator.clipboard.writeText(paste.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-sm font-semibold text-zinc-900">
              Paste <span className="font-mono text-zinc-600">#{pasteId}</span>
            </h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-600">
              {paste.content.length.toLocaleString()} chars
            </span>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
            <span>
              Remaining views:{" "}
              <strong className="font-medium text-zinc-800">
                {paste.remaining_views === null
                  ? "Unlimited"
                  : paste.remaining_views}
              </strong>
            </span>
            <span>
              Expires:{" "}
              <strong className="font-medium text-zinc-800">
                {paste.expires_at === null
                  ? "Never"
                  : new Date(paste.expires_at).toUTCString()}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyContent}
            className="rounded-md bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:ring-offset-2"
          >
            {copied ? "Copied!" : "Copy Content"}
          </button>
          <Link
            href="/"
            className="rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 hover:text-zinc-900"
          >
            Back to Home
          </Link>
        </div>
      </div>

      <section
        aria-label="Paste content"
        className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm"
      >
        <pre className="overflow-x-auto whitespace-pre-wrap break-words p-5 font-mono text-sm leading-relaxed text-zinc-900">
          <code>{paste.content}</code>
        </pre>
      </section>
    </div>
  );
}
