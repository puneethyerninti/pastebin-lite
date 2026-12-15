"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ShinyText from "@/components/reactbits/ShinyText";
import type { FetchPasteResponse } from "@/types/paste";

interface PasteViewerProps {
  pasteId: string;
  paste: FetchPasteResponse;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "Expired";
  const totalSeconds = Math.ceil(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return `in ${parts.join(" ")}`;
}

export function PasteViewer({ pasteId, paste }: PasteViewerProps) {
  const [copied, setCopied] = useState(false);
  const [localExpiry, setLocalExpiry] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<string | null>(null);
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    if (!paste.expires_at) return undefined;
    const expiryDate = new Date(paste.expires_at);
    if (Number.isNaN(expiryDate.getTime())) return undefined;

    const formatted = new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "short",
    }).format(expiryDate);
    setLocalExpiry(formatted);

    const updateCountdown = () => {
      const remainingMs = expiryDate.getTime() - Date.now();
      if (remainingMs <= 0) {
        setCountdown("Expired");
        setIsExpired(true);
        return true;
      }
      setCountdown(formatRemaining(remainingMs));
      return false;
    };

    if (updateCountdown()) return undefined;
    const timer = window.setInterval(() => {
      if (updateCountdown()) {
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paste.expires_at]);

  async function handleCopyContent() {
    try {
      await navigator.clipboard.writeText(paste.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (isExpired) {
    return (
      <div className="rounded-xl border border-rose-500/35 bg-zinc-900/90 p-8 text-center shadow-2xl backdrop-blur-md">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-rose-400">
          404 · Expired
        </p>
        <h1 className="mt-2 text-xl font-semibold text-zinc-50">
          <ShinyText
            text="This paste has expired"
            color="#fafafa"
            shineColor="#fb7185"
            speed={2.4}
            delay={1.5}
            shineWidth={42}
            glow={0.25}
          />
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
          Paste <span className="font-mono text-zinc-200">#{pasteId}</span>{" "}
          reached its expiration time ({localExpiry ?? paste.expires_at}) and is
          no longer available.
        </p>
        <div className="mt-6">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-md bg-emerald-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300"
          >
            Create a New Paste
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/85 p-4 shadow-xl backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-sm font-semibold text-zinc-100">
              <ShinyText
                text={`Paste #${pasteId}`}
                color="#f4f4f5"
                shineColor="#61dca3"
                speed={2.8}
                delay={2}
                shineWidth={35}
                glow={0.15}
              />
            </h1>
            <span className="rounded border border-zinc-700/80 bg-zinc-950/80 px-2 py-0.5 font-mono text-xs text-zinc-300">
              {paste.content.length.toLocaleString()} chars
            </span>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span>
              Remaining views:{" "}
              <strong className="font-medium text-emerald-300">
                {paste.remaining_views === null
                  ? "Unlimited"
                  : paste.remaining_views}
              </strong>
            </span>
            <span>
              Expires:{" "}
              <strong
                className="font-medium text-zinc-200"
                title={paste.expires_at ?? undefined}
              >
                {paste.expires_at === null
                  ? "Never"
                  : (localExpiry ?? paste.expires_at)}
              </strong>
              {countdown ? (
                <span className="ml-1.5 font-mono text-emerald-300/90">
                  ({countdown})
                </span>
              ) : null}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyContent}
            className="rounded-md bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-zinc-900"
          >
            {copied ? "Copied!" : "Copy Content"}
          </button>
          <Link
            href="/"
            className="rounded-md border border-zinc-700 bg-zinc-950/80 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 hover:text-white"
          >
            Back to Home
          </Link>
        </div>
      </div>

      <section
        aria-label="Paste content"
        className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-950/90 shadow-2xl backdrop-blur-md"
      >
        <pre className="overflow-x-auto whitespace-pre-wrap break-words p-5 font-mono text-sm leading-relaxed text-zinc-100">
          <code>{paste.content}</code>
        </pre>
      </section>
    </div>
  );
}
