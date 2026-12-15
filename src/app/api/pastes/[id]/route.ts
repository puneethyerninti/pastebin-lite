import type { NextRequest } from "next/server";
import { jsonResponse, sanitizeLogError } from "@/lib/http";
import { consumePasteView } from "@/lib/paste-service";
import { InvalidTestTimeError, resolveLogicalNow } from "@/lib/time";
import type { ApiErrorResponse, FetchPasteResponse } from "@/types/paste";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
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

  const { id } = await context.params;

  try {
    const paste = await consumePasteView(id, logicalNow);
    if (!paste) {
      return jsonResponse<ApiErrorResponse>(
        { error: "Paste not found or unavailable" },
        404,
      );
    }

    return jsonResponse<FetchPasteResponse>(paste, 200);
  } catch (error) {
    console.error("[pastes:get] Failed to retrieve paste:", sanitizeLogError(error));
    return jsonResponse<ApiErrorResponse>(
      { error: "Failed to retrieve paste" },
      500,
    );
  }
}
