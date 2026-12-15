"use client";

import { useState, type FormEvent } from "react";
import ShinyText from "@/components/reactbits/ShinyText";
import TimeWheel from "@/components/reactbits/TimeWheel";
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

function padTwo(n: number): string {
  return String(n).padStart(2, "0");
}

function getTargetFromClock(hhmm: string): {
  target: Date;
  isTomorrow: boolean;
  seconds: number;
} {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const now = new Date();
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  let isTomorrow = false;
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
    isTomorrow = true;
  }
  const seconds = Math.max(
    1,
    Math.round((target.getTime() - now.getTime()) / 1000),
  );
  return { target, isTomorrow, seconds };
}

function formatClockPreview(hhmm: string): string {
  const { target, isTomorrow, seconds } = getTargetFromClock(hhmm);
  const timeLabel = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(target);
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${isTomorrow ? "Tomorrow" : "Today"} at ${timeLabel} (~${mins.toLocaleString()}m)`;
}

function formatDurationBadge(rawSeconds: string): string {
  const trimmed = rawSeconds.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return "No time limit";
  const total = Number(trimmed);
  if (!Number.isFinite(total) || total <= 0) return "No time limit";
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  if (secs > 0) parts.push(`${secs}s`);
  return `${parts.join(" ")} (${total.toLocaleString()}s)`;
}

export function CreatePasteForm() {
  const [content, setContent] = useState("");
  const [ttlMode, setTtlMode] = useState<"duration" | "clock">("duration");
  const [ttlInput, setTtlInput] = useState("");
  const [clockTime, setClockTime] = useState("12:00");
  const [maxViewsInput, setMaxViewsInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdPaste, setCreatedPaste] = useState<CreatePasteResponse | null>(
    null,
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  const lineCount =
    content.length === 0 ? 0 : content.split(/\r\n|\r|\n/).length;

  function switchToClockMode() {
    const defaultDate = new Date(Date.now() + 10 * 60 * 1000);
    const initialClock = `${padTwo(defaultDate.getHours())}:${padTwo(
      defaultDate.getMinutes(),
    )}`;
    setClockTime(initialClock);
    const { seconds } = getTargetFromClock(initialClock);
    setTtlInput(String(seconds));
    setTtlMode("clock");
  }

  function handleClockChange(hhmm: string) {
    setClockTime(hhmm);
    const { seconds } = getTargetFromClock(hhmm);
    setTtlInput(String(seconds));
  }

  function parseOptionalPositiveInt(
    raw: string,
    fieldName: string,
  ): { value?: number; error?: string } {
    const trimmed = raw.trim();
    if (trimmed === "") {
      return { value: undefined };
    }
    if (!/^\d+$/.test(trimmed)) {
      return {
        error: `${fieldName} must be an integer greater than or equal to 1.`,
      };
    }
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      return {
        error: `${fieldName} must be an integer greater than or equal to 1.`,
      };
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
      setErrorMessage(
        "Could not copy URL automatically. Please copy it manually.",
      );
    }
  }

  function handleReset() {
    setContent("");
    setTtlMode("duration");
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
          className="rounded-xl border border-emerald-400/35 bg-zinc-900/90 p-6 shadow-2xl backdrop-blur-md"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                Paste Created
              </span>
              <h2 className="mt-2 text-lg font-semibold text-zinc-50">
                <ShinyText
                  text="Your shareable link is ready"
                  color="#fafafa"
                  shineColor="#61dca3"
                  speed={2.2}
                  delay={1.5}
                  shineWidth={42}
                  glow={0.2}
                />
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Anyone with this URL can view the paste until its configured
                expiration or view limit is reached.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="shrink-0 rounded-md border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 hover:text-white"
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
              className="w-full rounded-md border border-zinc-700 bg-zinc-950/90 px-3 py-2 font-mono text-sm text-emerald-300 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400"
            />
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="rounded-md bg-emerald-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-zinc-900"
              >
                {copiedUrl ? "Copied!" : "Copy URL"}
              </button>
              <a
                href={createdPaste.url}
                className="inline-flex items-center justify-center rounded-md border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-zinc-900"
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
        className="rounded-xl border border-zinc-800/90 bg-zinc-900/85 p-5 shadow-2xl backdrop-blur-md sm:p-6"
      >
        <div className="space-y-6">
          <div>
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <label
                htmlFor="paste-content"
                className="block text-sm font-medium text-zinc-100"
              >
                Paste Content
              </label>
              <span className="font-mono text-xs text-zinc-400">
                {content.length.toLocaleString()} chars ·{" "}
                {lineCount.toLocaleString()} {lineCount === 1 ? "line" : "lines"}
              </span>
            </div>

            <textarea
              id="paste-content"
              name="content"
              rows={12}
              required
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Paste code, logs, configuration, or plain text here..."
              aria-invalid={errorMessage !== null && content.length === 0}
              className="block w-full resize-y rounded-lg border border-zinc-800 bg-zinc-950/90 px-3.5 py-3 font-mono text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400/70 focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-emerald-400/50"
            />
          </div>

          <div className="grid gap-6 border-t border-zinc-800/80 pt-5 md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="ttl-seconds"
                  className="block text-sm font-medium text-zinc-100"
                >
                  Expiration (Optional)
                </label>
                <div
                  role="tablist"
                  aria-label="Expiration mode"
                  className="inline-flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={ttlMode === "duration"}
                    onClick={() => setTtlMode("duration")}
                    className={`rounded px-2.5 py-1 transition ${
                      ttlMode === "duration"
                        ? "bg-zinc-800 font-medium text-emerald-300"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Seconds
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={ttlMode === "clock"}
                    onClick={switchToClockMode}
                    className={`rounded px-2.5 py-1 transition ${
                      ttlMode === "clock"
                        ? "bg-zinc-800 font-medium text-emerald-300"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Exact Time
                  </button>
                </div>
              </div>

              {ttlMode === "duration" ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-zinc-400">
                      Leave blank for no time limit.
                    </p>
                    <span className="font-mono text-xs text-emerald-300/90">
                      {formatDurationBadge(ttlInput)}
                    </span>
                  </div>
                  <input
                    id="ttl-seconds"
                    name="ttl_seconds"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={ttlInput}
                    onChange={(e) => setTtlInput(e.target.value)}
                    placeholder="Seconds (e.g. 3600)"
                    className="block w-full rounded-md border border-zinc-800 bg-zinc-950/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400/70 focus:outline-none focus:ring-1 focus:ring-emerald-400/50"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {TTL_PRESETS.map((preset) => (
                      <button
                        key={preset.seconds}
                        type="button"
                        onClick={() => setTtlInput(String(preset.seconds))}
                        className="rounded border border-zinc-800 bg-zinc-950/80 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-emerald-400/40 hover:bg-zinc-800 hover:text-emerald-200"
                      >
                        {preset.label}
                      </button>
                    ))}
                    {ttlInput !== "" ? (
                      <button
                        type="button"
                        onClick={() => setTtlInput("")}
                        className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-lg border border-zinc-800 bg-zinc-950/75 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-400">
                      Expire at local clock time:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTtlInput("");
                        setTtlMode("duration");
                      }}
                      className="text-xs text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline"
                    >
                      Clear limit
                    </button>
                  </div>
                  <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-between">
                    <TimeWheel
                      format="12h"
                      value={clockTime}
                      onChange={handleClockChange}
                      visibleRows={3}
                      rowHeight={34}
                      fontSize={18}
                      surfaceColor="#09090b"
                      selectionColor="#18181b"
                      inkColor="#61dca3"
                      ariaLabel="Select expiration clock time"
                    />
                    <div className="text-center sm:text-right">
                      <p className="font-mono text-xs text-emerald-300">
                        {formatClockPreview(clockTime)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                        Sets ttl_seconds = {ttlInput || "—"}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="max-views"
                  className="block text-sm font-medium text-zinc-100"
                >
                  Maximum Views (Optional)
                </label>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Leave blank for unlimited views.
                </p>
              </div>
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
                className="block w-full rounded-md border border-zinc-800 bg-zinc-950/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400/70 focus:outline-none focus:ring-1 focus:ring-emerald-400/50"
              />
              <div className="flex flex-wrap gap-1.5">
                {VIEW_PRESETS.map((preset) => (
                  <button
                    key={preset.count}
                    type="button"
                    onClick={() => setMaxViewsInput(String(preset.count))}
                    className="rounded border border-zinc-800 bg-zinc-950/80 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-emerald-400/40 hover:bg-zinc-800 hover:text-emerald-200"
                  >
                    {preset.label}
                  </button>
                ))}
                {maxViewsInput !== "" ? (
                  <button
                    type="button"
                    onClick={() => setMaxViewsInput("")}
                    className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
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
              className="rounded-md border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-sm text-rose-200"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 border-t border-zinc-800/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-400">
              Whitespace and line breaks are preserved exactly as entered.
            </p>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center rounded-md bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-sm transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Creating Paste..." : "Create Paste"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
