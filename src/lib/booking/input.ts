// Shape validation for POST /api/bookings. Pure, no database.

export interface BookingInput {
  businessSlug: string;
  resourceId: string;
  serviceId?: string;
  start: Date;
  durationMinutes?: number;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  notes?: string;
}

export type ParseResult =
  | { ok: true; value: BookingInput }
  | { ok: false; field: string; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+()\-\s]{5,30}$/;
const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

/** Hidden field real people never fill in. */
export function isHoneypotFilled(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const h = (body as Record<string, unknown>).honeypot;
  return typeof h === "string" && h.trim() !== "";
}

function fail(field: string, message: string): ParseResult {
  return { ok: false, field, message };
}

function optionalString(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t === "" ? undefined : t;
}

/**
 * Customers need a name and an email. Staff need a name plus a phone or an
 * email (walk-ins and phone bookings often have no email).
 */
export function parseBookingInput(body: unknown, opts: { staff: boolean }): ParseResult {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return fail("body", "Request body must be a JSON object.");
  }
  const b = body as Record<string, unknown>;

  const businessSlug = optionalString(b.businessSlug);
  if (!businessSlug || businessSlug.length > 80) return fail("businessSlug", "Venue is required.");

  if (!isUuid(b.resourceId)) return fail("resourceId", "Pick a court, room or other resource.");
  const resourceId = b.resourceId;

  let serviceId: string | undefined;
  if (b.serviceId !== undefined && b.serviceId !== null && b.serviceId !== "") {
    if (!isUuid(b.serviceId)) return fail("serviceId", "Unknown service.");
    serviceId = b.serviceId;
  }

  if (typeof b.start !== "string" || !HAS_ZONE.test(b.start)) {
    return fail("start", "Start time must be an ISO timestamp with a timezone.");
  }
  const start = new Date(b.start);
  if (Number.isNaN(start.getTime())) return fail("start", "Start time is not a valid date.");

  let durationMinutes: number | undefined;
  if (b.durationMinutes !== undefined && b.durationMinutes !== null) {
    if (
      typeof b.durationMinutes !== "number" ||
      !Number.isInteger(b.durationMinutes) ||
      b.durationMinutes < 1 ||
      b.durationMinutes > 1440
    ) {
      return fail("durationMinutes", "Length must be a whole number of minutes.");
    }
    durationMinutes = b.durationMinutes;
  }

  const customerName = optionalString(b.customerName);
  if (!customerName) return fail("customerName", "Please enter your name.");
  if (customerName.length > 100) return fail("customerName", "That name is too long.");

  const customerEmail = optionalString(b.customerEmail)?.toLowerCase();
  if (customerEmail && (customerEmail.length > 254 || !EMAIL.test(customerEmail))) {
    return fail("customerEmail", "That email address doesn't look right.");
  }

  const customerPhone = optionalString(b.customerPhone);
  if (customerPhone && !PHONE.test(customerPhone)) {
    return fail("customerPhone", "That phone number doesn't look right.");
  }

  if (opts.staff) {
    if (!customerEmail && !customerPhone) {
      return fail("customerPhone", "Enter a phone number or an email.");
    }
  } else if (!customerEmail) {
    return fail("customerEmail", "Please enter your email so we can send your booking.");
  }

  const notes = optionalString(b.notes);
  if (notes && notes.length > 500) return fail("notes", "Notes are limited to 500 characters.");

  return {
    ok: true,
    value: {
      businessSlug,
      resourceId,
      serviceId,
      start,
      durationMinutes,
      customerName,
      customerEmail,
      customerPhone,
      notes,
    },
  };
}
