import { hashesMatch, sha256Hex } from "../booking/codes";

/*
 * Cron routes need the shared secret in the x-cron-secret header (PRD 7.8).
 * Returns a response to send back when the request must be refused, or null
 * when it may run. Without CRON_SECRET configured nothing runs.
 */
export function refuseUnlessCron(request: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) {
    return Response.json({ error: "NOT_CONFIGURED", message: "CRON_SECRET is not set." }, { status: 503 });
  }
  const given = request.headers.get("x-cron-secret") ?? "";
  if (!hashesMatch(sha256Hex(given), sha256Hex(secret))) {
    return Response.json({ error: "UNAUTHENTICATED", message: "Invalid cron secret." }, { status: 401 });
  }
  return null;
}
