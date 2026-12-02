import type { SupabaseClient } from "@supabase/supabase-js";
import { rowsToWeek, weekToRows, DEFAULT_TIMEZONE, type VenueConfig } from "./config";

type Outcome = { ok: true } | { ok: false; code: "SLUG_TAKEN" | "INTERNAL"; message: string };

const FAIL: Outcome = { ok: false, code: "INTERNAL", message: "Something went wrong. Please try again." };

function businessColumns(c: VenueConfig) {
  return {
    name: c.name,
    category: c.category || null,
    description: c.description || null,
    address: c.address || null,
    slot_minutes: c.rules.slotMinutes,
    min_duration_minutes: c.rules.minDurationMinutes,
    max_duration_minutes: c.rules.maxDurationMinutes,
    lead_minutes: c.rules.leadMinutes,
    max_advance_days: c.rules.maxAdvanceDays,
    cancel_cutoff_hours: c.rules.cancelCutoffHours,
    buffer_minutes: c.rules.bufferMinutes,
    max_active_per_email: c.rules.maxActivePerEmail,
    require_approval: c.rules.requireApproval,
    pending_hold_hours: c.rules.pendingHoldHours,
    reminder_minutes: c.rules.reminderMinutes,
  };
}

function hoursRows(businessId: string, c: VenueConfig, resourceIds: string[]) {
  const rows = weekToRows(c.hours).map((r) => ({ ...r, business_id: businessId, resource_id: null as string | null }));
  c.resources.forEach((r, i) => {
    if (r.hours) {
      for (const row of weekToRows(r.hours)) {
        rows.push({ ...row, business_id: businessId, resource_id: resourceIds[i] });
      }
    }
  });
  return rows;
}

/*
 * Creates the business and its parts. The database trigger makes the
 * creator the owner. If any later step fails, the business is deleted
 * (everything cascades) so nothing half-built is left behind.
 */
export async function createVenue(admin: SupabaseClient, userId: string, c: VenueConfig): Promise<Outcome & { id?: string }> {
  const { data: biz, error } = await admin
    .from("businesses")
    .insert({ created_by: userId, slug: c.slug, timezone: DEFAULT_TIMEZONE, ...businessColumns(c) })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") {
      return { ok: false, code: "SLUG_TAKEN", message: "That web address is already taken. Try another." };
    }
    console.error("createVenue business", error.code, error.message);
    return FAIL;
  }
  const id = biz.id as string;

  try {
    const { data: res, error: re } = await admin
      .from("resources")
      .insert(c.resources.map((r) => ({ business_id: id, name: r.name })))
      .select("id");
    if (re || !res || res.length !== c.resources.length) throw re ?? new Error("resource count");
    const resourceIds = (res as { id: string }[]).map((r) => r.id);

    if (c.services.length > 0) {
      const { error: se } = await admin.from("services").insert(
        c.services.map((s) => ({
          business_id: id,
          name: s.name,
          duration_minutes: s.durationMinutes,
          price_php: s.pricePhp,
        }))
      );
      if (se) throw se;
    }

    const { error: he } = await admin.from("opening_hours").insert(hoursRows(id, c, resourceIds));
    if (he) throw he;
    return { ok: true, id };
  } catch (e) {
    console.error("createVenue parts", e);
    await admin.from("businesses").delete().eq("id", id);
    return FAIL;
  }
}

/*
 * Applies an edited configuration. Resources and services that were removed
 * are deactivated, not deleted, because past bookings point at them. New
 * hours are inserted before the old rows are removed, so a failure never
 * leaves a venue without hours.
 */
export async function updateVenue(admin: SupabaseClient, businessId: string, c: VenueConfig): Promise<Outcome> {
  try {
    const { error: be } = await admin.from("businesses").update(businessColumns(c)).eq("id", businessId);
    if (be) throw be;

    const { data: oldRes } = await admin.from("resources").select("id").eq("business_id", businessId).eq("active", true);
    const existingRes = new Set(((oldRes ?? []) as { id: string }[]).map((r) => r.id));
    const resourceIds: string[] = [];
    for (const r of c.resources) {
      if (r.id && existingRes.has(r.id)) {
        const { error } = await admin.from("resources").update({ name: r.name }).eq("id", r.id);
        if (error) throw error;
        resourceIds.push(r.id);
      } else {
        const { data, error } = await admin.from("resources").insert({ business_id: businessId, name: r.name }).select("id").single();
        if (error || !data) throw error ?? new Error("resource insert");
        resourceIds.push(data.id as string);
      }
    }
    const keepRes = new Set(resourceIds);
    const dropRes = [...existingRes].filter((id) => !keepRes.has(id));
    if (dropRes.length > 0) {
      const { error } = await admin.from("resources").update({ active: false }).in("id", dropRes);
      if (error) throw error;
    }

    const { data: oldSvc } = await admin.from("services").select("id").eq("business_id", businessId).eq("active", true);
    const existingSvc = new Set(((oldSvc ?? []) as { id: string }[]).map((s) => s.id));
    const keepSvc = new Set<string>();
    for (const s of c.services) {
      const fields = { name: s.name, duration_minutes: s.durationMinutes, price_php: s.pricePhp };
      if (s.id && existingSvc.has(s.id)) {
        const { error } = await admin.from("services").update(fields).eq("id", s.id);
        if (error) throw error;
        keepSvc.add(s.id);
      } else {
        const { error } = await admin.from("services").insert({ business_id: businessId, ...fields });
        if (error) throw error;
      }
    }
    const dropSvc = [...existingSvc].filter((id) => !keepSvc.has(id));
    if (dropSvc.length > 0) {
      const { error } = await admin.from("services").update({ active: false }).in("id", dropSvc);
      if (error) throw error;
    }

    const { data: oldHours } = await admin.from("opening_hours").select("id").eq("business_id", businessId);
    const { error: he } = await admin.from("opening_hours").insert(hoursRows(businessId, c, resourceIds));
    if (he) throw he;
    const oldIds = ((oldHours ?? []) as { id: string }[]).map((h) => h.id);
    if (oldIds.length > 0) {
      const { error } = await admin.from("opening_hours").delete().in("id", oldIds);
      if (error) throw error;
    }
    return { ok: true };
  } catch (e) {
    console.error("updateVenue", e);
    return FAIL;
  }
}

/* Reads a venue back into the shape the form edits. */
export async function loadVenueConfig(admin: SupabaseClient, businessId: string): Promise<VenueConfig | null> {
  const [biz, res, svc, hrs] = await Promise.all([
    admin.from("businesses").select("*").eq("id", businessId).maybeSingle(),
    admin.from("resources").select("id,name").eq("business_id", businessId).eq("active", true).order("name"),
    admin.from("services").select("id,name,duration_minutes,price_php").eq("business_id", businessId).eq("active", true).order("duration_minutes").order("name"),
    admin.from("opening_hours").select("resource_id,weekday,open_time,close_time").eq("business_id", businessId),
  ]);
  const b = biz.data;
  if (!b) return null;

  const rows = (hrs.data ?? []) as { resource_id: string | null; weekday: number; open_time: string; close_time: string }[];
  return {
    name: b.name,
    slug: b.slug,
    category: b.category ?? "",
    description: b.description ?? "",
    address: b.address ?? "",
    rules: {
      slotMinutes: b.slot_minutes,
      minDurationMinutes: b.min_duration_minutes,
      maxDurationMinutes: b.max_duration_minutes,
      leadMinutes: b.lead_minutes,
      maxAdvanceDays: b.max_advance_days,
      cancelCutoffHours: b.cancel_cutoff_hours,
      bufferMinutes: b.buffer_minutes,
      maxActivePerEmail: b.max_active_per_email,
      requireApproval: b.require_approval,
      pendingHoldHours: b.pending_hold_hours,
      reminderMinutes: b.reminder_minutes,
    },
    hours: rowsToWeek(rows.filter((r) => r.resource_id === null)),
    resources: ((res.data ?? []) as { id: string; name: string }[]).map((r) => {
      const own = rows.filter((h) => h.resource_id === r.id);
      return { id: r.id, name: r.name, hours: own.length > 0 ? rowsToWeek(own) : null };
    }),
    services: ((svc.data ?? []) as { id: string; name: string; duration_minutes: number; price_php: string | number | null }[]).map((s) => ({
      id: s.id,
      name: s.name,
      durationMinutes: s.duration_minutes,
      pricePhp: s.price_php === null ? null : Number(s.price_php),
    })),
  };
}
