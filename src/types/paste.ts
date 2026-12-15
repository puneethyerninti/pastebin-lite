export interface CreatePasteRequest {
  content: string;
  ttl_seconds?: number;
  max_views?: number;
}

export interface CreatePasteResponse {
  id: string;
  url: string;
}

export interface FetchPasteResponse {
  content: string;
  remaining_views: number | null;
  expires_at: string | null;
}

export interface HealthResponse {
  ok: boolean;
  error?: string;
}

export interface ApiErrorResponse {
  error: string;
  details?: Record<string, string[] | undefined>;
}
