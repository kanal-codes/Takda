import QRCode from "qrcode";
import { normalizeCode } from "@/lib/booking/checkInCode";

/*
 * GET /api/bookings/[code]/qr.png: the check-in QR for the confirmation email
 * (PRD QR-1). It encodes only {BASE_URL}/checkin/{code}, so it needs no
 * database lookup and tells nobody anything about a booking. The code is an
 * identifier, never authority: checking in always needs a staff session.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/bookings/[code]/qr.png">) {
  const { code: raw } = await ctx.params;
  const code = normalizeCode(raw);
  if (!code) return new Response("Not found", { status: 404 });

  const base = process.env.NEXT_PUBLIC_BASE_URL || new URL(request.url).origin;
  const png = await QRCode.toBuffer(`${base}/checkin/${code}`, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 360,
  });
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
