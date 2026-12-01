import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Crockford base32 without I, L, O, U (PRD FR-10). 32 symbols, so masking a
// random byte with 31 is perfectly uniform (no modulo bias).
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** 8-character booking code (about 40 bits). Low-risk identifier, never authority. */
export function generateBookingCode(): string {
  let out = "";
  for (const byte of randomBytes(8)) out += ALPHABET[byte & 31];
  return out;
}

/** 32 random bytes; emailed to the customer, only its hash is stored. */
export function generateManageToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/* Constant-time comparison of two SHA-256 hex digests. */
export function hashesMatch(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}
