import type { BookingMailData, PasswordResetMailData, RecoveryMailData, StaffInviteMailData, Template } from "./types";

export interface Rendered {
  subject: string;
  html: string;
  text: string;
}

export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shell(title: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<div style="max-width:520px;margin:0 auto;padding:24px 16px">
<div style="background:#ffffff;border-radius:12px;padding:24px">
<h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>
${body}
</div>
<p style="font-size:12px;color:#475569;text-align:center;margin-top:16px">Sent by Takda. Sakto ang oras.</p>
</div></body></html>`;
}

function detailsTable(rows: [string, string][]): string {
  const tr = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#475569">${esc(k)}</td><td style="padding:4px 0;font-weight:bold">${esc(v)}</td></tr>`
    )
    .join("");
  return `<table style="font-size:15px;border-collapse:collapse;margin:0 0 16px">${tr}</table>`;
}

function button(href: string, label: string): string {
  return `<p style="margin:16px 0"><a href="${esc(href)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:15px">${esc(label)}</a></p>`;
}

function rowsOf(d: BookingMailData): [string, string][] {
  return [
    ["Venue", d.businessName],
    [d.resourceName, `${d.dayLabel}, ${d.timeLabel}`],
    ...(d.address ? ([["Address", d.address]] as [string, string][]) : []),
    ["Booking code", d.code],
  ];
}

/* QR for the front desk. The code is also in the details table in case the client blocks images. */
function qrBlock(d: BookingMailData): string {
  if (!d.qrUrl) return "";
  return `<p style="margin:0 0 4px"><img src="${esc(d.qrUrl)}" width="180" height="180" alt="Check-in QR code for booking ${esc(d.code)}" style="display:block;border:1px solid #e2e8f0;border-radius:8px"></p><p style="font-size:13px;color:#475569;margin:0 0 16px">Show this at the front desk. If the picture doesn't load, say your booking code: ${esc(d.code)}.</p>`;
}

function confirmed(d: BookingMailData): Rendered {
  const cancelLine = d.cancelBy ? `You can cancel for free until ${d.cancelBy}.` : "";
  const html = shell(
    "You're booked",
    `${detailsTable(rowsOf(d))}${qrBlock(d)}${d.manageUrl ? button(d.manageUrl, "View or cancel booking") : ""}${
      cancelLine ? `<p style="font-size:14px;color:#334155">${esc(cancelLine)}</p>` : ""
    }<p style="font-size:14px;color:#334155">A calendar file is attached.</p>`
  );
  const text = [
    `You're booked at ${d.businessName}.`,
    "",
    ...rowsOf(d).map(([k, v]) => `${k}: ${v}`),
    ...(d.qrUrl ? ["", `Show your booking code (${d.code}) or the QR code in this email at the front desk.`] : []),
    ...(d.manageUrl ? ["", `View or cancel: ${d.manageUrl}`] : []),
    ...(cancelLine ? ["", cancelLine] : []),
  ].join("\n");
  return { subject: `Booked: ${d.resourceName}, ${d.dayLabel} ${d.timeLabel}`, html, text };
}

function requestReceived(d: BookingMailData): Rendered {
  const wait = d.holdUntil ? `If the venue hasn't answered by ${d.holdUntil}, the request expires and the time is freed.` : "";
  const html = shell(
    "Request received",
    `<p style="font-size:15px;margin:0 0 12px">${esc(d.businessName)} needs to approve this booking. You'll get another email as soon as they answer.</p>${detailsTable(rowsOf(d))}${
      d.manageUrl ? button(d.manageUrl, "View or cancel request") : ""
    }${wait ? `<p style="font-size:14px;color:#334155">${esc(wait)}</p>` : ""}`
  );
  const text = [
    `${d.businessName} needs to approve this booking. You'll get another email as soon as they answer.`,
    "",
    ...rowsOf(d).map(([k, v]) => `${k}: ${v}`),
    ...(d.manageUrl ? ["", `View or cancel: ${d.manageUrl}`] : []),
    ...(wait ? ["", wait] : []),
  ].join("\n");
  return { subject: `Request received: ${d.resourceName}, ${d.dayLabel} ${d.timeLabel}`, html, text };
}

function requestApproved(d: BookingMailData): Rendered {
  const html = shell(
    "You're booked",
    `<p style="font-size:15px;margin:0 0 12px">${esc(d.businessName)} approved your request.</p>${detailsTable(rowsOf(d))}${qrBlock(d)}<p style="font-size:14px;color:#334155">A calendar file is attached. To cancel, use the link in your earlier request email.</p>`
  );
  const text = [
    `${d.businessName} approved your request.`,
    "",
    ...rowsOf(d).map(([k, v]) => `${k}: ${v}`),
    ...(d.qrUrl ? ["", `Show your booking code (${d.code}) or the QR code in this email at the front desk.`] : []),
  ].join("\n");
  return { subject: `Confirmed: ${d.resourceName}, ${d.dayLabel} ${d.timeLabel}`, html, text };
}

function requestDeclined(d: BookingMailData): Rendered {
  const html = shell(
    "Request declined",
    `${detailsTable(rowsOf(d))}<p style="font-size:14px;color:#334155">${esc(d.businessName)} couldn't take this booking. The time is free for others, and you can request another time.</p>`
  );
  const text = [
    `${d.businessName} couldn't take your booking.`,
    "",
    ...rowsOf(d).map(([k, v]) => `${k}: ${v}`),
  ].join("\n");
  return { subject: `Declined: ${d.resourceName}, ${d.dayLabel} ${d.timeLabel}`, html, text };
}

function requestExpired(d: BookingMailData): Rendered {
  const html = shell(
    "Request expired",
    `${detailsTable(rowsOf(d))}<p style="font-size:14px;color:#334155">${esc(d.businessName)} didn't answer in time, so the time was freed. You're welcome to request it again.</p>`
  );
  const text = [
    `${d.businessName} didn't answer your request in time, so the time was freed.`,
    "",
    ...rowsOf(d).map(([k, v]) => `${k}: ${v}`),
  ].join("\n");
  return { subject: `Expired: ${d.resourceName}, ${d.dayLabel} ${d.timeLabel}`, html, text };
}

function reminder(d: BookingMailData): Rendered {
  const html = shell(
    "Your booking is coming up",
    `${detailsTable(rowsOf(d))}${qrBlock(d)}<p style="font-size:14px;color:#334155">To cancel or see details, use the link in your confirmation email.</p>`
  );
  const text = [
    `Reminder: your booking at ${d.businessName} is coming up.`,
    "",
    ...rowsOf(d).map(([k, v]) => `${k}: ${v}`),
    ...(d.qrUrl ? ["", `Show your booking code (${d.code}) or the QR code in this email at the front desk.`] : []),
  ].join("\n");
  return { subject: `Reminder: ${d.resourceName}, ${d.dayLabel} ${d.timeLabel}`, html, text };
}

function cancelled(d: BookingMailData): Rendered {
  const html = shell(
    "Booking cancelled",
    `${detailsTable(rowsOf(d))}<p style="font-size:14px;color:#334155">This time is free again. You can book another time any time.</p>`
  );
  const text = [
    `Your booking at ${d.businessName} was cancelled.`,
    "",
    ...rowsOf(d).map(([k, v]) => `${k}: ${v}`),
  ].join("\n");
  return { subject: `Cancelled: ${d.resourceName}, ${d.dayLabel} ${d.timeLabel}`, html, text };
}

function recovery(d: RecoveryMailData): Rendered {
  const blocks = d.bookings
    .map(
      (b) =>
        `${detailsTable([
          [b.resourceName, `${b.dayLabel}, ${b.timeLabel}`],
          ["Booking code", b.code],
        ])}${button(b.manageUrl, "View or cancel")}`
    )
    .join("<hr style=\"border:0;border-top:1px solid #e2e8f0;margin:16px 0\">");
  const html = shell(
    "Your booking links",
    `${blocks}<p style="font-size:13px;color:#475569">Older links for these bookings no longer work. If you didn't ask for this, you can ignore it.</p>`
  );
  const text = [
    `Your upcoming bookings at ${d.businessName}:`,
    "",
    ...d.bookings.flatMap((b) => [
      `${b.resourceName}: ${b.dayLabel}, ${b.timeLabel} (code ${b.code})`,
      `View or cancel: ${b.manageUrl}`,
      "",
    ]),
    "Older links for these bookings no longer work.",
  ].join("\n");
  return { subject: `Your bookings at ${d.businessName}`, html, text };
}

function staffInvite(d: StaffInviteMailData): Rendered {
  const label = d.needsPassword ? "Set your password" : "Sign in";
  const intro = d.needsPassword
    ? `You've been added as staff at ${d.businessName}. Choose a password to get started.`
    : `You've been added as staff at ${d.businessName}. Sign in with your existing account.`;
  const html = shell(
    "You've been invited",
    `<p style="font-size:15px;margin:0 0 8px">${esc(intro)}</p>${button(d.actionUrl, label)}<p style="font-size:13px;color:#475569">If you weren't expecting this, you can ignore it.</p>`
  );
  const text = [intro, "", `${label}: ${d.actionUrl}`, "", "If you weren't expecting this, you can ignore it."].join("\n");
  return { subject: `You've been invited to ${d.businessName}`, html, text };
}

function passwordReset(d: PasswordResetMailData): Rendered {
  const intro = "Someone asked to reset the password for this email address. Choose a new one with the button below.";
  const html = shell(
    "Reset your password",
    `<p style="font-size:15px;margin:0 0 8px">${esc(intro)}</p>${button(d.actionUrl, "Choose a new password")}<p style="font-size:13px;color:#475569">The link works once. If you didn't ask for this, you can ignore it and your password stays the same.</p>`
  );
  const text = [
    intro,
    "",
    `Choose a new password: ${d.actionUrl}`,
    "",
    "The link works once. If you didn't ask for this, you can ignore it and your password stays the same.",
  ].join("\n");
  return { subject: "Reset your Takda password", html, text };
}

export function renderEmail(template: Template, data: Record<string, unknown>): Rendered {
  switch (template) {
    case "booking_confirmed":
      return confirmed(data as unknown as BookingMailData);
    case "booking_cancelled":
      return cancelled(data as unknown as BookingMailData);
    case "booking_recovery":
      return recovery(data as unknown as RecoveryMailData);
    case "staff_invite":
      return staffInvite(data as unknown as StaffInviteMailData);
    case "password_reset":
      return passwordReset(data as unknown as PasswordResetMailData);
    case "request_received":
      return requestReceived(data as unknown as BookingMailData);
    case "request_approved":
      return requestApproved(data as unknown as BookingMailData);
    case "request_declined":
      return requestDeclined(data as unknown as BookingMailData);
    case "request_expired":
      return requestExpired(data as unknown as BookingMailData);
    case "reminder":
      return reminder(data as unknown as BookingMailData);
    default:
      throw new Error(`Template not implemented yet: ${template}`);
  }
}
