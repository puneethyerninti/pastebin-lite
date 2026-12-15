function firstHeaderValue(value: string | null): string | undefined {
  if (!value) return undefined;
  const first = value.split(",")[0]?.trim();
  return first && first.length > 0 ? first : undefined;
}

/**
 * Derives the public request origin dynamically from incoming request headers
 * so returned URLs always match the active deployment domain without hardcoding hosts.
 */
export function getRequestOrigin(headers: Headers, requestUrl?: string): string {
  const forwardedHost = firstHeaderValue(headers.get("x-forwarded-host"));
  const host = firstHeaderValue(headers.get("host"));
  const effectiveHost = forwardedHost ?? host;

  const forwardedProto = firstHeaderValue(
    headers.get("x-forwarded-proto"),
  )?.toLowerCase();

  let requestProto: string | undefined;
  let requestOrigin: string | undefined;
  if (requestUrl) {
    try {
      const parsed = new URL(requestUrl);
      requestProto = parsed.protocol.replace(":", "").toLowerCase();
      if (parsed.origin && parsed.origin !== "null") {
        requestOrigin = parsed.origin;
      }
    } catch {
      // Ignore malformed request URL and fall back to headers/env
    }
  }

  if (effectiveHost) {
    const protocol =
      forwardedProto === "http" || forwardedProto === "https"
        ? forwardedProto
        : requestProto === "http" || requestProto === "https"
          ? requestProto
          : "https";
    return `${protocol}://${effectiveHost}`;
  }

  if (requestOrigin) {
    return requestOrigin;
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (appUrl) {
    try {
      return new URL(appUrl).origin;
    } catch {
      // Fall through to VERCEL_URL
    }
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const normalized = vercelUrl.replace(/^https?:\/\//i, "");
    return `https://${normalized}`;
  }

  throw new Error("Unable to determine application origin from request.");
}
