import type { SupabaseClient } from "@supabase/supabase-js";
import type { BookingRules, OpeningWindow } from "../availability";
import type { Schedule } from "./alternatives";
import { formatRange, parseRange } from "./range";

const MINUTE = 60_000;

export interface Business {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  slot_minutes: number;
  min_duration_minutes: number;
  max_duration_minutes: number;
  lead_minutes: number;
  max_advance_days: number;
  cancel_cutoff_hours: number;
  buffer_minutes: number;
  max_active_per_email: number;
  require_approval: boolean;
  pending_hold_hours: number;
  reminder_minutes: number;
}

export interface Resource {
  id: string;
  business_id: string;
  name: string;
}

export interface Service {
  id: string;
  duration_minutes: number;
}

export interface PublicService extends Service {
  name: string;
  price_php: number | null;
}

export function rulesOf(b: Business): BookingRules {
  return {
    slotMinutes: b.slot_minutes,
    minDurationMinutes: b.min_duration_minutes,
    maxDurationMinutes: b.max_duration_minutes,
    leadMinutes: b.lead_minutes,
    maxAdvanceDays: b.max_advance_days,
    bufferMinutes: b.buffer_minutes,
  };
}

const BUSINESS_COLUMNS =
  "id,name,slug,timezone,slot_minutes,min_duration_minutes,max_duration_minutes," +
  "lead_minutes,max_advance_days,cancel_cutoff_hours,buffer_minutes," +
  "max_active_per_email,require_approval,pending_hold_hours,reminder_minutes";

export async function getBusinessBySlug(admin: SupabaseClient, slug: string) {
  const { data } = await admin
    .from("businesses")
    .select(BUSINESS_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  return (data as Business | null) ?? null;
}

export async function getBusinessById(admin: SupabaseClient, id: string) {
  const { data } = await admin
    .from("businesses")
    .select(BUSINESS_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  return (data as Business | null) ?? null;
}

export async function getActiveResources(admin: SupabaseClient, businessId: string) {
  const { data } = await admin
    .from("resources")
    .select("id,business_id,name")
    .eq("business_id", businessId)
    .eq("active", true)
    .order("name");
  return (data as Resource[] | null) ?? [];
}

export async function getActiveService(
  admin: SupabaseClient,
  businessId: string,
  serviceId: string
) {
  const { data } = await admin
    .from("services")
    .select("id,duration_minutes")
    .eq("id", serviceId)
    .eq("business_id", businessId)
    .eq("active", true)
    .maybeSingle();
  return (data as Service | null) ?? null;
}

export async function getActiveServices(admin: SupabaseClient, businessId: string) {
  const { data } = await admin
    .from("services")
    .select("id,name,duration_minutes,price_php")
    .eq("business_id", businessId)
    .eq("active", true)
    .order("duration_minutes")
    .order("name");
  return (data as PublicService[] | null) ?? [];
}

/** Is this signed-in user an owner or staff member of the business? */
export async function isMemberOf(admin: SupabaseClient, businessId: string, userId: string) {
  const { data } = await admin
    .from("business_members")
    .select("role")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  return data !== null;
}

export async function roleIn(admin: SupabaseClient, businessId: string, userId: string) {
  const { data } = await admin
    .from("business_members")
    .select("role")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  return (data?.role as "owner" | "staff" | undefined) ?? null;
}

/**
 * Opening windows, blackouts and held bookings for one resource over a range.
 * A resource with its own opening_hours rows uses only those; otherwise the
 * business-wide rows apply. Held bookings are every booking that still holds
 * its slot, loaded a buffer past the range end so the gap before a later
 * booking is visible too.
 */
export async function loadSchedule(
  admin: SupabaseClient,
  business: Business,
  resourceId: string,
  from: Date,
  to: Date
): Promise<Schedule> {
  const wide = new Date(to.getTime() + business.buffer_minutes * MINUTE);
  const heldRange = formatRange(from, wide);
  const range = formatRange(from, to);

  const [hours, blackouts, bookings] = await Promise.all([
    admin
      .from("opening_hours")
      .select("resource_id,weekday,open_time,close_time,close_day_offset")
      .eq("business_id", business.id)
      .or(`resource_id.is.null,resource_id.eq.${resourceId}`),
    admin
      .from("blackout_dates")
      .select("during")
      .eq("business_id", business.id)
      .or(`resource_id.is.null,resource_id.eq.${resourceId}`)
      .filter("during", "ov", range),
    admin
      .from("bookings")
      .select("during,buffer_minutes")
      .eq("resource_id", resourceId)
      .not("status", "in", "(cancelled,declined,no_show)")
      .filter("held", "ov", heldRange),
  ]);

  type HoursRow = {
    resource_id: string | null;
    weekday: number;
    open_time: string;
    close_time: string;
    close_day_offset: 0 | 1;
  };
  const rows = (hours.data as HoursRow[] | null) ?? [];
  const own = rows.filter((r) => r.resource_id === resourceId);
  const chosen = own.length > 0 ? own : rows.filter((r) => r.resource_id === null);
  const windows: OpeningWindow[] = chosen.map((r) => ({
    weekday: r.weekday,
    openTime: r.open_time,
    closeTime: r.close_time,
    closeDayOffset: r.close_day_offset,
  }));

  return {
    windows,
    blackouts: ((blackouts.data as { during: string }[] | null) ?? []).map((b) =>
      parseRange(b.during)
    ),
    booked: ((bookings.data as { during: string; buffer_minutes: number }[] | null) ?? []).map(
      (b) => {
        const r = parseRange(b.during);
        return { start: r.start, end: r.end, bufferMinutes: b.buffer_minutes };
      }
    ),
  };
}
