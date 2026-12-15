import { NextResponse } from "next/server";

export function jsonResponse<T>(body: T, status: number): NextResponse<T> {
  return NextResponse.json(body, {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function sanitizeLogError(error: unknown): string {
  const raw = error instanceof Error ? error.message : "Unknown error";
  return raw.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "postgres://[REDACTED]");
}

