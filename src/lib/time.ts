const MAX_EPOCH_MS = 8_640_000_000_000_000;

export class InvalidTestTimeError extends Error {
  readonly status = 400;

  constructor(message: string) {
    super(message);
    this.name = "InvalidTestTimeError";
  }
}

export function isTestModeEnabled(): boolean {
  return process.env.TEST_MODE === "1";
}

/**
 * Resolves the logical current time for paste expiry comparisons only.
 * Actual system/database timestamps (such as created_at) must remain separate.
 */
export function resolveLogicalNow(headers: Headers): Date {
  if (!isTestModeEnabled()) {
    return new Date();
  }

  const rawHeader = headers.get("x-test-now-ms");
  if (rawHeader === null) {
    return new Date();
  }

  const trimmed = rawHeader.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new InvalidTestTimeError(
      "Invalid x-test-now-ms header: expected integer milliseconds since epoch.",
    );
  }

  const ms = Number(trimmed);
  if (
    !Number.isSafeInteger(ms) ||
    ms < -MAX_EPOCH_MS ||
    ms > MAX_EPOCH_MS
  ) {
    throw new InvalidTestTimeError(
      "Invalid x-test-now-ms header: timestamp is out of valid range.",
    );
  }

  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    throw new InvalidTestTimeError("Invalid x-test-now-ms header.");
  }

  return date;
}
