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
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
  const data: BookingMailData = {
    businessName: business.name,
    resourceName: p.resourceName,
    address,
    ...labelsFor(business.timezone, booking.start, booking.end),
    code: booking.code,
    manageUrl: p.manageUrl,
    qrUrl: base ? `${base}/api/bookings/${booking.code}/qr.png` : undefined,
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

async function mailData(
  admin: SupabaseClient,
  business: Business,
  resourceName: string,
  booking: BookingRef,
  extra: Partial<BookingMailData> = {}
): Promise<BookingMailData> {
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
  return {
    businessName: business.name,
    resourceName,
    address: await addressOf(admin, business.id),
    ...labelsFor(business.timezone, booking.start, booking.end),
    code: booking.code,
    qrUrl: base ? `${base}/api/bookings/${booking.code}/qr.png` : undefined,
    ...extra,
  };
}

function icsAttachment(business: Business, resourceName: string, booking: BookingRef, address?: string) {
  const ics = buildIcs({
    uid: booking.id,
    start: booking.start,
    end: booking.end,
    summary: `${business.name}: ${resourceName}`,
    location: address,
  });
  return { filename: "booking.ics", contentType: "text/calendar", content: Buffer.from(ics, "utf8").toString("base64") };
}

type Sender = { business: Business; resourceName: string; booking: BookingRef; to: string | null };

/* Approval mode: the customer's request was received. Carries the manage link so they can cancel it. */
export async function sendRequestReceived(
  admin: SupabaseClient,
  p: Sender & { manageUrl?: string; expiresAt: Date }
) {
  const { business, booking } = p;
  const holdUntil = `${formatDayLabel(utcToLocalDate(p.expiresAt, business.timezone))}, ${formatClock(p.expiresAt, business.timezone)}`;
  await notify(admin, {
    businessId: business.id,
    bookingId: booking.id,
    to: p.to,
    template: "request_received",
    data: { ...(await mailData(admin, business, p.resourceName, booking, { manageUrl: p.manageUrl, holdUntil, qrUrl: undefined })) },
  });
}

/* Approval mode: staff approved. Same content as a confirmation, plus the calendar file. */
export async function sendRequestApproved(admin: SupabaseClient, p: Sender) {
  const { business, booking } = p;
  const data = await mailData(admin, business, p.resourceName, booking);
  await notify(admin, {
    businessId: business.id,
    bookingId: booking.id,
    to: p.to,
    template: "request_approved",
    data: { ...data },
    attachments: [icsAttachment(business, p.resourceName, booking, data.address)],
  });
}

export async function sendRequestDeclined(admin: SupabaseClient, p: Sender) {
  await notify(admin, {
    businessId: p.business.id,
    bookingId: p.booking.id,
    to: p.to,
    template: "request_declined",
    data: { ...(await mailData(admin, p.business, p.resourceName, p.booking, { qrUrl: undefined })) },
  });
}

export async function sendRequestExpired(admin: SupabaseClient, p: Sender) {
  await notify(admin, {
    businessId: p.business.id,
    bookingId: p.booking.id,
    to: p.to,
    template: "request_expired",
    data: { ...(await mailData(admin, p.business, p.resourceName, p.booking, { qrUrl: undefined })) },
  });
}

/* Resolves to whether the provider accepted it, so the job can retry a failed reminder. */
export async function sendReminder(admin: SupabaseClient, p: Sender): Promise<boolean> {
  return notify(admin, {
    businessId: p.business.id,
    bookingId: p.booking.id,
    to: p.to,
    template: "reminder",
    data: { ...(await mailData(admin, p.business, p.resourceName, p.booking)) },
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
