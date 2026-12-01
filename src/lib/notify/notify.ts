import type { SupabaseClient } from "@supabase/supabase-js";
import { createEmailChannel } from "./emailChannel";
import type { Attachment, NotificationChannel, SendResult, Template } from "./types";

interface NotifyInput {
  businessId: string;
  bookingId?: string | null;
  to?: string | null;
  template: Template;
  data: Record<string, unknown>;
  attachments?: Attachment[];
}

/*
 * Sends one notification and logs the attempt. Never throws: a failed
 * notification must not fail a booking (PRD FR-19). Skips when there is no
 * address (FR-22). Resolves to whether the message was accepted by the provider.
 */
export async function notify(
  admin: SupabaseClient,
  input: NotifyInput,
  channel: NotificationChannel = createEmailChannel()
): Promise<boolean> {
  if (!input.to) return false;

  let result: SendResult;
  try {
    result = await channel.send({
      to: input.to,
      template: input.template,
      data: input.data,
      attachments: input.attachments,
    });
  } catch (e) {
    result = { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  try {
    const { error } = await admin.from("notification_log").insert({
      business_id: input.businessId,
      booking_id: input.bookingId ?? null,
      channel: channel.name,
      template: input.template,
      to_address: input.to,
      status: result.ok ? "sent" : "failed",
      provider_message_id: result.providerId ?? null,
      error: result.error ?? null,
    });
    if (error) console.error("notification_log insert failed", error.message);
  } catch (e) {
    console.error("notification_log insert failed", e);
  }

  if (!result.ok) console.error(`notification ${input.template} failed:`, result.error);
  return result.ok;
}
