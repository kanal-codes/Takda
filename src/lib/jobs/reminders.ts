import type { SupabaseClient } from "@supabase/supabase-js";
import { sendReminder } from "../notify/bookingMail";
import { parseRange } from "../booking/range";
import { getBusinessById, type Business } from "../booking/schedule";
import { MAX_REMINDER_MINUTES, reminderDue } from "./rules";

const MINUTE = 60_000;

interface Candidate {
  id: string;
  code: string;
  business_id: string;
  resource_id: string;
  customer_email: string;
  during: string;
}

export interface ReminderRun {
  checked: number;
  sent: number;
  failed: number;
}

/*
 * Reminders (PRD 7.8): every confirmed booking with an email, not yet
 * reminded, that starts within its venue's reminder window. Safe to run more
 * than once and tolerant of missed runs: a booking is claimed by setting
 * reminder_sent_at where it is still null, so two overlapping runs cannot both
 * send. If the email is not accepted the claim is released and the next run
 * tries again, until the booking starts.
 */
export async function runReminders(admin: SupabaseClient, now: Date = new Date()): Promise<ReminderRun> {
  const horizon = new Date(now.getTime() + MAX_REMINDER_MINUTES * MINUTE);
  const { data, error } = await admin
    .from("bookings")
    .select("id,code,business_id,resource_id,customer_email,during")
    .eq("status", "confirmed")
    .is("reminder_sent_at", null)
    .not("customer_email", "is", null)
    .overlaps("during", `[${now.toISOString()},${horizon.toISOString()})`)
    .limit(500);
  if (error) {
    console.error("reminders query failed", error.code, error.message);
    return { checked: 0, sent: 0, failed: 0 };
  }

  const businesses = new Map<string, Business | null>();
  const resources = new Map<string, string>();
  const run: ReminderRun = { checked: 0, sent: 0, failed: 0 };

  for (const row of (data ?? []) as Candidate[]) {
    run.checked++;
    if (!businesses.has(row.business_id)) businesses.set(row.business_id, await getBusinessById(admin, row.business_id));
    const business = businesses.get(row.business_id);
    if (!business) continue;

    const range = parseRange(row.during);
    if (!reminderDue(range.start, now, business.reminder_minutes)) continue;

    const { data: claimed } = await admin
      .from("bookings")
      .update({ reminder_sent_at: now.toISOString() })
      .eq("id", row.id)
      .eq("status", "confirmed")
      .is("reminder_sent_at", null)
      .select("id");
    if (!claimed || claimed.length === 0) continue; // someone else got there first

    if (!resources.has(row.resource_id)) {
      const { data: res } = await admin.from("resources").select("name").eq("id", row.resource_id).maybeSingle();
      resources.set(row.resource_id, (res?.name as string | undefined) ?? "Booking");
    }
    const ok = await sendReminder(admin, {
      business,
      resourceName: resources.get(row.resource_id)!,
      booking: { id: row.id, code: row.code, start: range.start, end: range.end },
      to: row.customer_email,
    });
    if (ok) {
      run.sent++;
    } else {
      run.failed++;
      await admin.from("bookings").update({ reminder_sent_at: null }).eq("id", row.id);
    }
  }
  return run;
}
