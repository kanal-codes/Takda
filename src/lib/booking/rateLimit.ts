import type { SupabaseClient } from "@supabase/supabase-js";
import { sha256Hex } from "./codes";

export interface RateLimitResult {
  allowed: boolean;
  retryAfter: number; // seconds until the window resets
}

/** Client address from the proxy headers. Hash it before using it as a key. */
export function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/*
 * Dev-only switch for the concurrency test. Turns off the rate limits and
 * the form-token check. Ignored in production.
 */
export function spamChecksDisabled(): boolean {
  return process.env.RATE_LIMIT_DISABLED === "true" && process.env.NODE_ENV !== "production";
}

/**
 * Fixed-window limiter backed by the rate_limit_hit() Postgres function.
 * Keys are hashed, never raw IPs or emails. Fails open if the database call
 * itself errors, so an outage never turns into a self-inflicted booking block.
 */
export async function rateLimit(
  admin: SupabaseClient,
  bucket: string,
  rawKey: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const retryAfter = windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds);

  if (spamChecksDisabled()) return { allowed: true, retryAfter };

  const { data, error } = await admin.rpc("rate_limit_hit", {
    p_bucket: bucket,
    p_key: sha256Hex(rawKey),
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate_limit_hit failed", error.message);
    return { allowed: true, retryAfter };
  }
  return { allowed: data === true, retryAfter };
}
