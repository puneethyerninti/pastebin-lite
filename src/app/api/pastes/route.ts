import type { NextRequest } from "next/server";
import { jsonResponse, sanitizeLogError } from "@/lib/http";
import { createPaste } from "@/lib/paste-service";
import { InvalidTestTimeError, resolveLogicalNow } from "@/lib/time";
import { getRequestOrigin } from "@/lib/url";
import { createPasteSchema } from "@/lib/validation";
import type { ApiErrorResponse, CreatePasteResponse } from "@/types/paste";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let logicalNow: Date;
  try {
    logicalNow = resolveLogicalNow(request.headers);
  } catch (error) {
    if (error instanceof InvalidTestTimeError) {
      return jsonResponse<ApiErrorResponse>({ error: error.message }, 400);
    }
    return jsonResponse<ApiErrorResponse>(
      { error: "Invalid request timestamp" },
      400,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse<ApiErrorResponse>(
      { error: "Invalid JSON payload" },
      400,
    );
  }

  const parsed = createPasteSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid request body";
    return jsonResponse<ApiErrorResponse>(
      {
        error: firstIssue,
        details: fieldErrors,
      },
      400,
    );
  }

  try {
    const { id } = await createPaste(parsed.data, logicalNow);
    const origin = getRequestOrigin(request.headers, request.url);

    return jsonResponse<CreatePasteResponse>(
      {
        id,
        url: `${origin}/p/${id}`,
      },
      201,
    );
  } catch (error) {
    console.error("[pastes:create] Failed to create paste:", sanitizeLogError(error));
    return jsonResponse<ApiErrorResponse>(
      { error: "Failed to create paste" },
      500,
    );
  }
}
