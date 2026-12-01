import { createHmac, timingSafeEqual } from "node:crypto";

export const MIN_SUBMIT_MS = 3_000;
export const MAX_AGE_MS = 2 * 60 * 60 * 1000;

export type FormTokenCheck = "ok" | "invalid" | "too_fast" | "expired";

function mac(issuedAt: number, secret: string): string {
  return createHmac("sha256", secret).update(String(issuedAt)).digest("hex");
}

/* Token is "<issuedAtMs>.<hmac>". Issued when the booking form opens. */
export function signFormToken(now: number, secret: string): string {
  return `${now}.${mac(now, secret)}`;
}

export function checkFormToken(token: unknown, now: number, secret: string): FormTokenCheck {
  if (typeof token !== "string") return "invalid";
  const m = /^(\d{10,16})\.([0-9a-f]{64})$/.exec(token);
  if (!m) return "invalid";

  const issuedAt = Number(m[1]);
  const given = Buffer.from(m[2], "hex");
  const expected = Buffer.from(mac(issuedAt, secret), "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return "invalid";

  const age = now - issuedAt;
  if (age < 0) return "invalid";
  if (age < MIN_SUBMIT_MS) return "too_fast";
  if (age > MAX_AGE_MS) return "expired";
  return "ok";
}
