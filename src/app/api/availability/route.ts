import { NextResponse } from "next/server";
import { computeSlots, getOpenIntervals } from "@/lib/availability";
import { addDays, utcToLocalDate, zonedTimeToUtc } from "@/lib/availability/tz";
import { isUuid } from "@/lib/booking/input";
import { getClientIp, rateLimit } from "@/lib/booking/rateLimit";
import { getBusinessById, loadSchedule, rulesOf } from "@/lib/booking/schedule";
import { isStaffOf } from "@/lib/booking/session";
import { createAdminClient } from "@/lib/supabase/admin";

const NO_STORE = { "Cache-Control": "no-store" };

function err(status: number, error: string, message: string, extra: object = {}) {
  return NextResponse.json({ error, message, ...extra }, { status, headers: NO_STORE });
}

/** GET /api/availability?resourceId=<uuid>&from=<YYYY-MM-DD>: one week of slots. */
export async function GET(request: Request) {
  const admin = createAdminClient();
  const url = new URL(request.url);

  const resourceId = url.searchParams.get("resourceId");
  if (!isUuid(resourceId)) {
    return err(422, "INVALID_INPUT", "resourceId is required.", { field: "resourceId" });
  }

  const limited = await rateLimit(admin, "public:ip", getClientIp(request), 60, 60);
  if (!limited.allowed) {
    return err(429, "RATE_LIMITED", "Too many requests.", { retryAfter: limited.retryAfter });
  }

  const { data: resource } = await admin
    .from("resources")
    .select("id,business_id")
    .eq("id", resourceId)
    .eq("active", true)
    .maybeSingle();
  if (!resource) return err(404, "NOT_FOUND", "Resource not found.");

  const business = await getBusinessById(admin, resource.business_id);
  if (!business) return err(404, "NOT_FOUND", "Venue not found.");

  const now = new Date();
  const fromParam = url.searchParams.get("from");
  let day = utcToLocalDate(now, business.timezone);
  if (fromParam !== null) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromParam);
    const parsed = m ? { year: +m[1], month: +m[2], day: +m[3] } : null;
    const check = parsed && new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
    if (
      !parsed ||
      !check ||
      check.getUTCMonth() + 1 !== parsed.month ||
      check.getUTCDate() !== parsed.day
    ) {
      return err(422, "INVALID_INPUT", "from must be a date like 2026-12-04.", { field: "from" });
    }
    day = parsed;
  }

  const from = zonedTimeToUtc(day, 0, business.timezone);
  const to = zonedTimeToUtc(addDays(day, 7), 0, business.timezone);

  const { staff } = await isStaffOf(admin, business.id);
  const schedule = await loadSchedule(admin, business, resource.id, from, to);

  const slots = computeSlots({
    timezone: business.timezone,
    from,
    to,
    windows: schedule.windows,
    blackouts: schedule.blackouts,
    booked: schedule.booked,
    rules: rulesOf(business),
    now,
    actor: staff ? "staff" : "customer",
  });

  // Extra (additive): the open intervals, so the calendar can paint the gaps as closed.
  const open = getOpenIntervals({
    timezone: business.timezone,
    windows: schedule.windows,
    from,
    to,
  })
    .filter((iv) => iv.end > from && iv.start < to)
    .map((iv) => ({ start: iv.start.toISOString(), end: iv.end.toISOString() }));

  return NextResponse.json(
    {
      timezone: business.timezone,
      slots: slots.map((s) => ({
        start: s.start.toISOString(),
        end: s.end.toISOString(),
        state: s.state,
      })),
      open,
    },
    { headers: NO_STORE }
  );
}
