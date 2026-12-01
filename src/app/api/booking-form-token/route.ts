import { NextResponse } from "next/server";
import { signFormToken } from "@/lib/booking/formToken";
import { getClientIp, rateLimit } from "@/lib/booking/rateLimit";
import { createAdminClient } from "@/lib/supabase/admin";

const NO_STORE = { "Cache-Control": "no-store" };

/* Signed timestamp issued when the booking form opens (spam control, PRD 8.3). */
export async function GET(request: Request) {
  const secret = process.env.FORM_TOKEN_SECRET;
  if (!secret) {
    console.error("FORM_TOKEN_SECRET is not set");
    return NextResponse.json(
      { error: "INTERNAL", message: "Something went wrong. Please try again." },
      { status: 500, headers: NO_STORE }
    );
  }

  const limited = await rateLimit(createAdminClient(), "public:ip", getClientIp(request), 60, 60);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED", message: "Too many requests.", retryAfter: limited.retryAfter },
      { status: 429, headers: NO_STORE }
    );
  }

  return NextResponse.json({ token: signFormToken(Date.now(), secret) }, { headers: NO_STORE });
}
