/* Pure helpers for booking codes typed or scanned at the front desk. */

// Crockford base32 without I, L, O, U (PRD FR-10), as generated in codes.ts.
const CODE = /^[0-9A-HJKMNP-TV-Z]{8}$/;

/** Uppercases, drops spaces and dashes, and returns the code if it is well formed. */
export function normalizeCode(input: string): string | null {
  const c = input.trim().toUpperCase().replace(/[\s-]/g, "");
  return CODE.test(c) ? c : null;
}

/** Accepts a scanned QR payload (the check-in URL) or a bare typed code. */
export function extractBookingCode(text: string): string | null {
  const m = text.match(/\/checkin\/([0-9A-Za-z]{8})(?:[/?#]|$)/);
  return normalizeCode(m ? m[1] : text);
}
