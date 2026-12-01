import { NextResponse, after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { labelsFor } from "../notify/bookingMail";
import { notify } from "../notify/notify";
import type { RecoveryMailData } from "../notify/types";
import { generateManageToken, sha256Hex } from "./codes";
import { getClientIp, rateLimit } from "./rateLimit";
import { parseRange } from "./range";
import { getBusinessBySlug } from "./schedule";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BOOKINGS = 10;

function empty(status: number, body?: object) {
  return body ? NextResponse.json(body, { status }) : new NextResponse(null, { status });
}

/*
 * Tokens are stored only as hashes, so they cannot be re-sent. Recovery
 * issues a fresh token for each upcoming booking and emails the new links.
 * The lookup runs after the response, so timing does not reveal whether
 * the address has bookings.
 */
async function recover(admin: SupabaseClient, slug: string, email: string) {
  const business = await getBusinessBySlug(admin, slug);
  if (!business) return;

  const { data } = await admin
    .from("bookings")
    .select("id,code,during,resource_id")
    .eq("business_id", business.id)
    .eq("customer_email", email)
    .in("status", ["pending", "confirmed"])
    .limit(50);

  const now = Date.now();
  const upcoming = ((data as { id: string; code: string; during: string; resource_id: string }[] | null) ?? [])
    .map((b) => ({ ...b, range: parseRange(b.during) }))
    .filter((b) => b.range.end.getTime() > now)
    .sort((a, b) => a.range.start.getTime() - b.range.start.getTime())
    .slice(0, MAX_BOOKINGS);
  if (upcoming.length === 0) return;

  const { data: res } = await admin
    .from("resources")
    .select("id,name")
    .in("id", [...new Set(upcoming.map((b) => b.resource_id))]);
  const names = new Map(((res as { id: string; name: string }[] | null) ?? []).map((r) => [r.id, r.name]));

  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
  const items: RecoveryMailData["bookings"] = [];
  for (const b of upcoming) {
    const token = generateManageToken();
    const { error } = await admin
      .from("bookings")
      .update({ manage_token_hash: sha256Hex(token) })
      .eq("id", b.id);
    if (error) {
      console.error("recover token update failed", error.message);
      continue;
    }
    items.push({
      resourceName: names.get(b.resource_id) ?? "Booking",
      ...labelsFor(business.timezone, b.range.start, b.range.end),
      code: b.code,
      manageUrl: `${base}/manage/${b.code}#token=${token}`,
    });
  }
  if (items.length === 0) return;

  const data2: RecoveryMailData = { businessName: business.name, bookings: items };
  await notify(admin, {
    businessId: business.id,
    to: email,
    template: "booking_recovery",
    data: { ...data2 },
  });
}

/* POST /api/bookings/recover: always 200 with an empty body (PRD C7). */
export async function handleRecover(request: Request): Promise<Response> {
  const admin = createAdminClient();

  const ip = await rateLimit(admin, "public:ip", getClientIp(request), 60, 60);
  if (!ip.allowed) return empty(429, { error: "RATE_LIMITED", message: "Too many requests.", retryAfter: ip.retryAfter });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return empty(400, { error: "INVALID_BODY", message: "Request body must be valid JSON." });
  }
  const b = (body ?? {}) as Record<string, unknown>;
  const slug = typeof b.businessSlug === "string" ? b.businessSlug : "";
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";

  if (!slug || !EMAIL.test(email) || email.length > 254) return empty(200);

  const limited = await rateLimit(admin, "recover:email", email, 3, 3600);
  if (!limited.allowed) {
    return empty(429, { error: "RATE_LIMITED", message: "Too many requests.", retryAfter: limited.retryAfter });
  }

  after(() =>
    recover(admin, slug, email).catch((e) => console.error("recover failed", e))
  );
  return empty(200);
}
