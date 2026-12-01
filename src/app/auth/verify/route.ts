import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/* POST: exchange the emailed one-time token for a session, then pick a password. */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const tokenHash = form.get("token_hash");
  const type = form.get("type");
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);

  if (typeof tokenHash !== "string" || type !== "recovery") return to("/login?error=link");

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
  return error ? to("/login?error=link") : to("/auth/set-password");
}
