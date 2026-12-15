"use client";

import { useState, type FormEvent } from "react";
import type { ApiErrorResponse, CreatePasteResponse } from "@/types/paste";

const TTL_PRESETS = [
  { label: "1 min", seconds: 60 },
  { label: "10 min", seconds: 600 },
  { label: "1 hour", seconds: 3600 },
  { label: "1 day", seconds: 86400 },
] as const;

const VIEW_PRESETS = [
  { label: "1 view", count: 1 },
  { label: "5 views", count: 5 },
  { label: "10 views", count: 10 },
] as const;

export function CreatePasteForm() {
  const [content, setContent] = useState("");
  const [ttlInput, setTtlInput] = useState("");
  const [maxViewsInput, setMaxViewsInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdPaste, setCreatedPaste] = useState<CreatePasteResponse | null>(
    null,
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  const lineCount = content.length === 0 ? 0 : content.split(/\r\n|\r|\n/).length;

  function parseOptionalPositiveInt(
    raw: string,
    fieldName: string,
  ): { value?: number; error?: string } {
    const trimmed = raw.trim();
    if (trimmed === "") {
      return { value: undefined };
    }
    if (!/^\d+$/.test(trimmed)) {
      return { error: `${fieldName} must be an integer greater than or equal to 1.` };
    }
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      return { error: `${fieldName} must be an integer greater than or equal to 1.` };
    }
    return { value: parsed };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setCopiedUrl(false);

    if (content.length === 0) {
      setErrorMessage("Paste content is required and cannot be empty.");
      return;
    }

    const ttlResult = parseOptionalPositiveInt(ttlInput, "Expiration (seconds)");
    if (ttlResult.error) {
      setErrorMessage(ttlResult.error);
      return;
    }

    const maxViewsResult = parseOptionalPositiveInt(
      maxViewsInput,
      "Maximum views",
    );
    if (maxViewsResult.error) {
      setErrorMessage(maxViewsResult.error);
      return;
    }

    const payload: {
      content: string;
      ttl_seconds?: number;
      max_views?: number;
    } = { content };

    if (ttlResult.value !== undefined) {
      payload.ttl_seconds = ttlResult.value;
    }
    if (maxViewsResult.value !== undefined) {
      payload.max_views = maxViewsResult.value;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/pastes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as
        | CreatePasteResponse
        | ApiErrorResponse
        | null;

      if (!response.ok || !data || !("url" in data)) {
        const message =
          data && "error" in data && data.error
            ? data.error
            : `Failed to create paste (HTTP ${response.status}).`;
        setErrorMessage(message);
        return;
      }

      setCreatedPaste(data);
    } catch {
      setErrorMessage(
        "Unable to reach the server. Please check your connection and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopyUrl() {
    if (!createdPaste) return;
    try {
      await navigator.clipboard.writeText(createdPaste.url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setErrorMessage("Could not copy URL automatically. Please copy it manually.");
    }
  }

  function handleReset() {
    setContent("");
    setTtlInput("");
    setMaxViewsInput("");
    setErrorMessage(null);
    setCreatedPaste(null);
    setCopiedUrl(false);
  }

  return (
    <div className="space-y-6">
      {createdPaste ? (
        <section
          aria-live="polite"
          className="rounded-lg border border-emerald-200 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                Paste Created
              </span>
              <h2 className="mt-2 text-lg font-semibold text-zinc-900">
                Your shareable link is ready
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Anyone with this URL can view the paste until its configured
                expiration or view limit is reached.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="shrink-0 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              Create Another
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              readOnly
              value={createdPaste.url}
              aria-label="Shareable paste URL"
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-md border border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-sm text-zinc-800 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:ring-offset-2"
              >
                {copiedUrl ? "Copied!" : "Copy URL"}
              </button>
              <a
                href={createdPaste.url}
                className="inline-flex items-center justify-center rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:ring-offset-2"
              >
                Open Paste
              </a>
            </div>
          </div>
        </section>
      ) : null}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="space-y-5">
          <div>
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <label
                htmlFor="paste-content"
                className="block text-sm font-medium text-zinc-900"
              >
                Paste Content
              </label>
              <span className="font-mono text-xs text-zinc-500">
                {content.length.toLocaleString()} chars ·{" "}
                {lineCount.toLocaleString()} {lineCount === 1 ? "line" : "lines"}
              </span>
            </div>

            <textarea
              id="paste-content"
              name="content"
              rows={13}
              required
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Paste code, logs, configuration, or plain text here..."
              aria-invalid={errorMessage !== null && content.length === 0}
              className="block w-full resize-y rounded-md border border-zinc-300 bg-zinc-50/50 px-3.5 py-3 font-mono text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
          </div>

          <div className="grid gap-5 border-t border-zinc-100 pt-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ttl-seconds"
                className="block text-sm font-medium text-zinc-900"
              >
                Expiration (TTL in seconds)
              </label>
              <p className="mt-0.5 text-xs text-zinc-500">
                Optional. Leave blank for no time limit.
              </p>
              <input
                id="ttl-seconds"
                name="ttl_seconds"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={ttlInput}
                onChange={(e) => setTtlInput(e.target.value)}
                placeholder="e.g. 3600"
                className="mt-2 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TTL_PRESETS.map((preset) => (
                  <button
                    key={preset.seconds}
                    type="button"
                    onClick={() => setTtlInput(String(preset.seconds))}
                    className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900"
                  >
                    {preset.label}
                  </button>
                ))}
                {ttlInput !== "" ? (
                  <button
                    type="button"
                    onClick={() => setTtlInput("")}
                    className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-xs text-zinc-500 transition hover:text-zinc-900"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="max-views"
                className="block text-sm font-medium text-zinc-900"
              >
                Maximum Views
              </label>
              <p className="mt-0.5 text-xs text-zinc-500">
                Optional. Leave blank for unlimited views.
              </p>
              <input
                id="max-views"
                name="max_views"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={maxViewsInput}
                onChange={(e) => setMaxViewsInput(e.target.value)}
                placeholder="e.g. 5"
                className="mt-2 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {VIEW_PRESETS.map((preset) => (
                  <button
                    key={preset.count}
                    type="button"
                    onClick={() => setMaxViewsInput(String(preset.count))}
                    className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900"
                  >
                    {preset.label}
                  </button>
                ))}
                {maxViewsInput !== "" ? (
                  <button
                    type="button"
                    onClick={() => setMaxViewsInput("")}
                    className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-xs text-zinc-500 transition hover:text-zinc-900"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 border-t border-zinc-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-500">
              Whitespace and line breaks are preserved exactly as entered.
            </p>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center rounded-md bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Creating Paste..." : "Create Paste"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
