import type { SupabaseClient } from "@supabase/supabase-js";
import { createEmailChannel } from "../notify/emailChannel";
import type { NotificationChannel } from "../notify/types";

/*
 * Password reset. The server generates the one-time recovery link itself and
 * sends it through Takda's own email channel (Supabase's default mailer is
 * heavily limited on the free plan). The response never says whether the
 * address has an account, and the lookup runs after the response so timing
 * does not say either. These emails are not written to notification_log,
 * because that table is per venue and a reset belongs to no venue.
 */
export async function sendPasswordReset(
  admin: SupabaseClient,
  email: string,
  channel: NotificationChannel = createEmailChannel()
): Promise<boolean> {
  try {
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
    const hashed = data?.properties?.hashed_token;
    if (error || !hashed) return false; // no account for this address: stay silent

    const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
    const actionUrl = `${base}/auth/confirm?token_hash=${encodeURIComponent(hashed)}&type=recovery&for=reset`;
    const result = await channel.send({ to: email, template: "password_reset", data: { actionUrl } });
    if (!result.ok) console.error("password reset email failed:", result.error);
    return result.ok;
  } catch (e) {
    console.error("password reset failed:", e instanceof Error ? e.message : e);
    return false;
  }
}
