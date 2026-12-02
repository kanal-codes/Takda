// Takda week 9 test: approval mode, reminders and expire-pending (PRD 7.2.2, 7.8).
//
//   npm run test:jobs
//
// Needs `npm run dev` running and CRON_SECRET (16+ characters) in .env.local.
// The customer path is used once, so the spam checks stay on: the script waits
// for the form token's minimum age like a real page does. Creates throwaway
// users, a venue and bookings, signs in through the real auth API, then deletes
// everything. Email attempts are checked in notification_log (sent or failed).

import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const {
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: anon,
  SUPABASE_SERVICE_ROLE_KEY: key,
  CRON_SECRET: cronSecret,
} = process.env;
if (!url || !anon || !key) {
  console.error("Missing Supabase env vars. Run with: node --env-file=.env.local ...");
  process.exit(1);
}
if (!cronSecret || cronSecret.length < 16) {
  console.error("Set CRON_SECRET (16+ characters) in .env.local, restart `npm run dev`, then run again.");
  process.exit(1);
}
const BASE = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
const ref = new URL(url).hostname.split(".")[0];
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, key, opts);
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const newCode = () => Array.from(randomBytes(8), (b) => ALPHABET[b & 31]).join("");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(email, password) {
  const client = createClient(url, anon, opts);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const value = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url");
  return value.match(/.{1,3000}/g).map((c, i) => `sb-${ref}-auth-token.${i}=${c}`).join("; ");
}

async function call(method, path, { cookie, body, headers } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...(headers ?? {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { status: res.status, json, text };
}
const cron = (path, secret = cronSecret) => call("GET", path, { headers: { "x-cron-secret": secret } });

/** Waits for an email attempt, which runs after the response is sent. */
async function waitForLog(businessId, template, bookingId) {
  for (let i = 0; i < 40; i++) {
    let q = admin.from("notification_log").select("template,status").eq("business_id", businessId).eq("template", template);
    if (bookingId) q = q.eq("booking_id", bookingId);
    const { data } = await q;
    if (data?.length) return data;
    await sleep(500);
  }
  return [];
}

const results = [];
const check = (name, pass, detail) => {
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function main() {
  console.log("Takda week 9 tests (approval mode and jobs)\n");
  const tag = randomBytes(4).toString("hex");
  const pw = randomBytes(12).toString("hex");
  const { data: u, error: ue } = await admin.auth.admin.createUser({ email: `takda-jobs-${tag}@takda.test`, password: pw, email_confirm: true });
  if (ue) throw ue;
  const ownerId = u.user.id;
  let businessId;

  try {
    const slug = `jtest-${tag}`;
    const { data: b, error: be } = await admin
      .from("businesses")
      .insert({ created_by: ownerId, name: `Jobs Test ${tag}`, slug, require_approval: true, reminder_minutes: 60, pending_hold_hours: 4 })
      .select("id")
      .single();
    if (be) throw be;
    businessId = b.id;
    await admin.from("opening_hours").insert(
      Array.from({ length: 7 }, (_, weekday) => ({ business_id: businessId, weekday, open_time: "00:00", close_time: "23:59", close_day_offset: 0 }))
    );
    let n = 0;
    const resource = async () => (await admin.from("resources").insert({ business_id: businessId, name: `Court ${++n}` }).select("id").single()).data.id;
    const insertBooking = async ({ startMin, durMin = 60, status = "confirmed", email = `cust-${tag}-${n + 1}@takda.test`, expiresMin = null }) => {
      const resource_id = await resource();
      const start = new Date(Date.now() + startMin * 60_000);
      const end = new Date(start.getTime() + durMin * 60_000);
      const row = {
        business_id: businessId, resource_id, customer_name: "Jobs Tester", customer_email: email,
        during: `[${start.toISOString()},${end.toISOString()})`, status, source: "web", code: newCode(),
        expires_at: expiresMin === null ? null : new Date(Date.now() + expiresMin * 60_000).toISOString(),
      };
      const { data, error } = await admin.from("bookings").insert(row).select("id,code").single();
      if (error) throw error;
      return data;
    };
    const dbRow = async (id) => (await admin.from("bookings").select("status,reminder_sent_at,cancel_reason,cancelled_at,manage_token_hash").eq("id", id).single()).data;

    // Cron access
    check("a cron route without the secret is refused (401)", (await call("GET", "/api/cron/reminders")).status === 401);
    check("a cron route with the wrong secret is refused (401)", (await cron("/api/cron/reminders", "x".repeat(24))).status === 401);

    // Reminders
    const soon = await insertBooking({ startMin: 30 });
    const later = await insertBooking({ startMin: 240 });
    const noEmail = await insertBooking({ startMin: 30, email: null });
    const started = await insertBooking({ startMin: -10 });
    const pendingSoon = await insertBooking({ startMin: 30, status: "pending", expiresMin: 120 });
    const r1 = await cron("/api/cron/reminders");
    check("the reminders route runs with the secret (200)", r1.status === 200, `status=${r1.status}`);
    check("a booking inside the window is marked reminded", !!(await dbRow(soon.id)).reminder_sent_at || (await waitForLog(businessId, "reminder", soon.id)).some((l) => l.status === "failed"));
    const soonLog = await waitForLog(businessId, "reminder", soon.id);
    check("the reminder attempt is logged for that booking", soonLog.length === 1, `rows=${soonLog.length}`);
    check("a booking outside the window is not reminded", (await dbRow(later.id)).reminder_sent_at === null);
    check("a booking with no email is not reminded", (await dbRow(noEmail.id)).reminder_sent_at === null);
    check("a booking that already started is not reminded", (await dbRow(started.id)).reminder_sent_at === null);
    check("a pending request is not reminded", (await dbRow(pendingSoon.id)).reminder_sent_at === null);
    await cron("/api/cron/reminders");
    await sleep(1500);
    const again = (await admin.from("notification_log").select("id").eq("business_id", businessId).eq("template", "reminder").eq("booking_id", soon.id)).data;
    check("running the job again does not send a second reminder", (again?.length ?? 0) === 1 || (await dbRow(soon.id)).reminder_sent_at === null, `rows=${again?.length}`);

    // Expire pending
    const stale = await insertBooking({ startMin: 300, status: "pending", expiresMin: -5 });
    const fresh = await insertBooking({ startMin: 300, status: "pending", expiresMin: 120 });
    const e1 = await cron("/api/cron/expire-pending");
    check("the expire-pending route runs with the secret (200)", e1.status === 200, `status=${e1.status}`);
    const staleRow = await dbRow(stale.id);
    check("an unanswered request past its hold is cancelled as expired", staleRow.status === "cancelled" && staleRow.cancel_reason === "expired" && staleRow.manage_token_hash === null, `status=${staleRow.status}, reason=${staleRow.cancel_reason}`);
    check("a request still inside its hold is left alone", (await dbRow(fresh.id)).status === "pending");
    check("the customer is emailed that it expired", (await waitForLog(businessId, "request_expired", stale.id)).length === 1);

    // Approval mode through the real booking route (customer path)
    const { data: resRow } = await admin.from("resources").insert({ business_id: businessId, name: "Approval Court" }).select("id").single();
    const tok = await call("GET", "/api/booking-form-token");
    await sleep(3400);
    const startAt = new Date(Date.now() + 26 * 3_600_000);
    startAt.setUTCMinutes(0, 0, 0);
    if ((startAt.getUTCHours() + 8) % 24 === 23) startAt.setUTCHours(startAt.getUTCHours() + 2); // the last hour is not fully inside 00:00 to 23:59
    const created = await call("POST", "/api/bookings", {
      headers: { "idempotency-key": crypto.randomUUID() },
      body: {
        businessSlug: slug, resourceId: resRow.id, start: startAt.toISOString(), durationMinutes: 60,
        customerName: "Approval Tester", customerEmail: `approval-${tag}@takda.test`, honeypot: "", formToken: tok.json?.token,
      },
    });
    check("with approval mode on, an online booking becomes a pending request (201)", created.status === 201 && created.json?.status === "pending", `status=${created.status}, body=${created.text.slice(0, 120)}`);
    const reqRow = (await admin.from("bookings").select("id,status,expires_at").eq("code", created.json?.code ?? "").maybeSingle()).data;
    check("the request has a hold time", !!reqRow?.expires_at);
    check("the customer is emailed that the request was received", reqRow ? (await waitForLog(businessId, "request_received", reqRow.id)).length === 1 : false);

    const ownerCookie = await login(`takda-jobs-${tag}@takda.test`, pw);
    const approve = await call("POST", `/api/bookings/${created.json?.code}/transition`, { cookie: ownerCookie, body: { action: "approve" } });
    check("staff approve the request (200 confirmed)", approve.status === 200 && approve.json?.status === "confirmed", `status=${approve.status}`);
    check("the customer is emailed the approval", reqRow ? (await waitForLog(businessId, "request_approved", reqRow.id)).length === 1 : false);
    const approvedRow = (await admin.from("bookings").select("status,expires_at").eq("id", reqRow.id).single()).data;
    check("an approved booking has no hold time left", approvedRow.status === "confirmed" && approvedRow.expires_at === null);
    const again2 = await call("POST", `/api/bookings/${created.json?.code}/transition`, { cookie: ownerCookie, body: { action: "approve" } });
    check("approving twice is refused (409)", again2.status === 409, `status=${again2.status}`);

    const toDecline = await insertBooking({ startMin: 600, status: "pending", expiresMin: 120 });
    const decline = await call("POST", `/api/bookings/${toDecline.code}/transition`, { cookie: ownerCookie, body: { action: "decline" } });
    check("staff decline a request (200 declined)", decline.status === 200 && decline.json?.status === "declined", `status=${decline.status}`);
    check("the customer is emailed the decision", (await waitForLog(businessId, "request_declined", toDecline.id)).length === 1);
  } finally {
    if (businessId) await admin.from("businesses").delete().eq("id", businessId);
    await admin.auth.admin.deleteUser(ownerId);
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\n${failed === 0 ? "All checks passed." : `${failed} check(s) FAILED.`}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("Test run crashed:", e);
  process.exit(1);
});
