import { jsonResponse, sanitizeLogError } from "@/lib/http";
import { checkDatabaseHealth } from "@/lib/paste-service";
import type { HealthResponse } from "@/types/paste";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await checkDatabaseHealth();
    return jsonResponse<HealthResponse>({ ok: true }, 200);
  } catch (error) {
    console.error("[healthz] Database health check failed:", sanitizeLogError(error));
    return jsonResponse<HealthResponse>(
      { ok: false, error: "Database unavailable" },
      503,
    );
  }
}
