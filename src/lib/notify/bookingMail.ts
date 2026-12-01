import type { SupabaseClient } from "@supabase/supabase-js";
import { utcToLocalDate } from "../availability/tz";
import type { Business } from "../booking/schedule";
import { formatClock, formatDayLabel, formatTimeRange } from "../calendar/format";
import { buildIcs } from "./ics";
import { notify } from "./notify";
import type { BookingMailData } from "./types";

const HOUR = 3_600_000;

export function labelsFor(timezone: string, start: Date, end: Date) {
  return {
    dayLabel: formatDayLabel(utcToLocalDate(start, timezone)),
    timeLabel: formatTimeRange(start, end, timezone),
  };
}

interface BookingRef {
  id: string;
  code: string;
  start: Date;
  end: Date;
}

async function addressOf(admin: SupabaseClient, businessId: string): Promise<string | undefined> {
  const { data } = await admin.from("businesses").select("address").eq("id", businessId).maybeSingle();
  return (data?.address as string | null) ?? undefined;
}

export function cancelByLabel(business: Business, start: Date, now: Date): string | undefined {
  const cutoff = new Date(start.getTime() - business.cancel_cutoff_hours * HOUR);
  if (cutoff.getTime() <= now.getTime()) return undefined;
  return `${formatDayLabel(utcToLocalDate(cutoff, business.timezone))}, ${formatClock(cutoff, business.timezone)}`;
}

export async function sendConfirmation(
  admin: SupabaseClient,
  p: { business: Business; resourceName: string; booking: BookingRef; to: string; manageUrl: string }
) {
  const { business, booking } = p;
  const address = await addressOf(admin, business.id);
  const data: BookingMailData = {
    businessName: business.name,
    resourceName: p.resourceName,
    address,
    ...labelsFor(business.timezone, booking.start, booking.end),
    code: booking.code,
    manageUrl: p.manageUrl,
    cancelBy: cancelByLabel(business, booking.start, new Date()),
  };
  const ics = buildIcs({
    uid: booking.id,
    start: booking.start,
    end: booking.end,
    summary: `${business.name}: ${p.resourceName}`,
    location: address,
  });
  await notify(admin, {
    businessId: business.id,
    bookingId: booking.id,
    to: p.to,
    template: "booking_confirmed",
    data: { ...data },
    attachments: [
      {
        filename: "booking.ics",
        contentType: "text/calendar",
        content: Buffer.from(ics, "utf8").toString("base64"),
      },
    ],
  });
}

export async function sendCancellation(
  admin: SupabaseClient,
  p: { business: Business; resourceName: string; booking: BookingRef; to: string | null }
) {
  const { business, booking } = p;
  const data: BookingMailData = {
    businessName: business.name,
    resourceName: p.resourceName,
    ...labelsFor(business.timezone, booking.start, booking.end),
    code: booking.code,
  };
  await notify(admin, {
    businessId: business.id,
    bookingId: booking.id,
    to: p.to,
    template: "booking_cancelled",
    data: { ...data },
  });
}
