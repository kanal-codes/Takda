import type { SupabaseClient } from "@supabase/supabase-js";
import { sendRequestExpired } from "../notify/bookingMail";
import { parseRange } from "../booking/range";
import { getBusinessById } from "../booking/schedule";

interface Pending {
  id: string;
  code: string;
  business_id: string;
  resource_id: string;
  customer_email: string | null;
  during: string;
}

/*
 * Expire pending (PRD 7.2.2 and 7.8): requests nobody answered before
 * expires_at become cancelled with reason "expired", which frees the slot,
 * and the customer is told. Conditional on status = 'pending', so an
 * approval that lands at the same moment simply wins and this skips the row.
 */
export async function runExpirePending(admin: SupabaseClient, now: Date = new Date()): Promise<{ expired: number }> {
  const { data, error } = await admin
    .from("bookings")
    .select("id,code,business_id,resource_id,customer_email,during")
    .eq("status", "pending")
    .lte("expires_at", now.toISOString())
    .limit(200);
  if (error) {
    console.error("expire-pending query failed", error.code, error.message);
    return { expired: 0 };
  }

  let expired = 0;
  for (const row of (data ?? []) as Pending[]) {
    const { data: updated } = await admin
      .from("bookings")
      .update({
        status: "cancelled",
        cancelled_at: now.toISOString(),
        cancelled_by: null,
        cancel_reason: "expired",
        manage_token_hash: null,
      })
      .eq("id", row.id)
      .eq("status", "pending")
      .select("id");
    if (!updated || updated.length === 0) continue;
    expired++;

    if (row.customer_email) {
      const business = await getBusinessById(admin, row.business_id);
      if (business) {
        const { data: res } = await admin.from("resources").select("name").eq("id", row.resource_id).maybeSingle();
        const range = parseRange(row.during);
        await sendRequestExpired(admin, {
          business,
          resourceName: (res?.name as string | undefined) ?? "Booking",
          booking: { id: row.id, code: row.code, start: range.start, end: range.end },
          to: row.customer_email,
        });
      }
    }
  }
  return { expired };
}
