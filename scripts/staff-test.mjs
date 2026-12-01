// Takda staff-path test (PRD O6, O7, FR-12, 8.2.1 transition).
//
//   npm run test:staff
//
// Needs `npm run dev` running. No rate-limit flag needed: the staff path
// skips the spam checks. Signs in as throwaway users through the real auth
// API and sends their session cookie, then deletes everything.

import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const {
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: anon,
  SUPABASE_SERVICE_ROLE_KEY: key,
} = process.env;
if (!url || !anon || !key) {
  console.error("Missing Supabase env vars. Run with: node --env-file=.env.local ...");
  process.exit(1);
}
const BASE = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
const ref = new URL(url).hostname.split(".")[0];
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, key, opts);

function slotAt(dayOffset, manilaHour) {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + dayOffset, manilaHour - 8));
}

/** Cookie header carrying a session in the format @supabase/ssr reads. */
async function login(email, password) {
  const client = createClient(url, anon, opts);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const value = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url");
  const name = `sb-${ref}-auth-token`;
  const chunks = value.match(/.{1,3000}/g);
  return chunks.map((c, i) => `${name}.${i}=${c}`).join("; ");
}

async function api(path, { cookie, body, key: idem } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...(idem ? { "idempotency-key": idem } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

const results = [];
const check = (name, pass, detail) => {
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function main() {
  console.log("Takda staff-path tests\n");
  const tag = randomBytes(4).toString("hex");
  const pw = randomBytes(12).toString("hex");
  const mk = async (label) => {
    const { data, error } = await admin.auth.admin.createUser({
      email: `takda-${label}-${tag}@takda.test`,
      password: pw,
      email_confirm: true,
    });
    if (error) throw error;
    return { id: data.user.id, email: data.user.email };
  };
  const owner = await mk("owner");
  const outsider = await mk("outsider");
  let businessId;

  try {
    const slug = `stest-${tag}`;
    const { data: b, error: be } = await admin
      .from("businesses")
      .insert({ created_by: owner.id, name: "Staff Test", slug })
      .select("id")
      .single();
    if (be) throw be;
    businessId = b.id;
    const { data: r } = await admin.from("resources").insert({ business_id: businessId, name: "Court" }).select("id").single();
    await admin.from("opening_hours").insert(
      Array.from({ length: 7 }, (_, weekday) => ({
        business_id: businessId, weekday, open_time: "08:00", close_time: "22:00", close_day_offset: 0,
      }))
    );

    const ownerCookie = await login(owner.email, pw);
    const outsiderCookie = await login(outsider.email, pw);
    const start = slotAt(3, 10);
    const payload = {
      businessSlug: slug,
      resourceId: r.id,
      start: start.toISOString(),
      durationMinutes: 60,
      customerName: "Phone Caller",
      customerPhone: "0917 000 0000",
      honeypot: "",
    };

    const anon1 = await api("/api/bookings/AAAAAAAA/transition", { body: { action: "cancel" } });
    check("transition without a session is refused (401)", anon1.status === 401, `status=${anon1.status}`);

    const made = await api("/api/bookings", { cookie: ownerCookie, body: payload, key: randomUUID() });
    check(
      "staff books a caller with a phone and no email or form token",
      made.status === 201 && !made.json?.manageUrl,
      `status=${made.status}`
    );
    const code = made.json?.code;
    const { data: row } = await admin.from("bookings").select("source,created_by,status,customer_email").eq("code", code).single();
    check(
      "stored with source staff, the staff user, confirmed, no email",
      row?.source === "staff" && row.created_by === owner.id && row.status === "confirmed" && row.customer_email === null
    );

    const clash = await api("/api/bookings", { cookie: ownerCookie, body: payload, key: randomUUID() });
    check("staff still cannot double-book (409 SLOT_TAKEN)", clash.status === 409 && clash.json?.error === "SLOT_TAKEN", `status=${clash.status}`);

    const out = await api(`/api/bookings/${code}/transition`, { cookie: outsiderCookie, body: { action: "cancel" } });
    check("a signed-in non-member cannot cancel (403)", out.status === 403 && out.json?.error === "FORBIDDEN_NOT_MEMBER", `status=${out.status}`);

    const bad = await api(`/api/bookings/${code}/transition`, { cookie: ownerCookie, body: { action: "explode" } });
    check("unknown action is rejected (422)", bad.status === 422, `status=${bad.status}`);

    const early = await api(`/api/bookings/${code}/transition`, { cookie: ownerCookie, body: { action: "no_show" } });
    check("no-show before the booking ends is refused (409)", early.status === 409 && early.json?.error === "INVALID_TRANSITION", `status=${early.status}`);

    const cancel = await api(`/api/bookings/${code}/transition`, { cookie: ownerCookie, body: { action: "cancel" } });
    check("staff cancels the booking", cancel.status === 200 && cancel.json?.status === "cancelled", `status=${cancel.status}`);
    const { data: after } = await admin.from("bookings").select("status,cancelled_by,cancel_reason,cancelled_at").eq("code", code).single();
    check(
      "cancellation is audited (staff user, reason, time)",
      after?.status === "cancelled" && after.cancelled_by === owner.id && after.cancel_reason === "staff" && !!after.cancelled_at
    );

    const again = await api(`/api/bookings/${code}/transition`, { cookie: ownerCookie, body: { action: "cancel" } });
    check("cancelling twice is refused (409)", again.status === 409, `status=${again.status}`);

    const rebook = await api("/api/bookings", { cookie: ownerCookie, body: payload, key: randomUUID() });
    check("the slot is free again", rebook.status === 201, `status=${rebook.status}`);
  } finally {
    if (businessId) await admin.from("businesses").delete().eq("id", businessId);
    await admin.auth.admin.deleteUser(owner.id);
    await admin.auth.admin.deleteUser(outsider.id);
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\n${failed === 0 ? "All checks passed." : `${failed} check(s) FAILED.`}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("Test run crashed:", e);
  process.exit(1);
});
