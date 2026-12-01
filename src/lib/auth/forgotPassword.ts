import { NextResponse, after } from "next/server";
import { getClientIp, rateLimit } from "@/lib/booking/rateLimit";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPasswordReset } from "./sendPasswordReset";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function handleForgot(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_BODY", message: "That request couldn't be read." }, { status: 400 });
  }
  const raw = (body as { email?: unknown } | null)?.email;
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 254) {
    return NextResponse.json(
      { error: "INVALID_INPUT", field: "email", message: "That email address doesn't look right." },
      { status: 422 }
    );
  }

  const admin = createAdminClient();
  const byIp = await rateLimit(admin, "forgot:ip", getClientIp(request), 10, 600);
  const byEmail = await rateLimit(admin, "forgot:email", email, 3, 3600);
  if (!byIp.allowed || !byEmail.allowed) {
    const retryAfter = Math.max(byIp.allowed ? 0 : byIp.retryAfter, byEmail.allowed ? 0 : byEmail.retryAfter);
    return NextResponse.json(
      { error: "RATE_LIMITED", retryAfter, message: "Too many requests. Please try again later." },
      { status: 429 }
    );
  }

  after(async () => {
    await sendPasswordReset(admin, email);
  });
  return new NextResponse(null, { status: 200 });
}
