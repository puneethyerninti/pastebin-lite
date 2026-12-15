import { z } from "zod";

export const MAX_TTL_SECONDS = 3_153_600_000; // 100 years in seconds
export const MAX_VIEWS = 2_147_483_647; // PostgreSQL 32-bit integer maximum

export const createPasteSchema = z.object({
  content: z
    .string({
      required_error: "content is required",
      invalid_type_error: "content must be a string",
    })
    .min(1, "content must be a non-empty string"),
  ttl_seconds: z
    .number({
      invalid_type_error: "ttl_seconds must be an integer",
    })
    .int("ttl_seconds must be an integer")
    .min(1, "ttl_seconds must be an integer >= 1")
    .max(MAX_TTL_SECONDS, "ttl_seconds exceeds maximum allowed value")
    .optional(),
  max_views: z
    .number({
      invalid_type_error: "max_views must be an integer",
    })
    .int("max_views must be an integer")
    .min(1, "max_views must be an integer >= 1")
    .max(MAX_VIEWS, "max_views exceeds maximum allowed value")
    .optional(),
});

export const pasteIdSchema = z
  .string()
  .min(1)
  .max(32)
  .regex(/^[A-Za-z0-9_-]+$/);
