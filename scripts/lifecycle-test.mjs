// Takda booking lifecycle test (PRD section 18.1, integration row).
//
//   npm run test:lifecycle
//
// Needs `npm run dev` running and RATE_LIMIT_DISABLED=true in .env.local
// (skips the rate limits and the form token; remove the flag afterwards).
// Emails are sent through Brevo if BREVO_API_KEY and EMAIL_FROM are set;
// otherwise the attempt is logged as failed, which this test accepts.
// Each run creates a throwaway user and venue, then deletes them.

import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) {
  console.error("Missing Supabase env vars. Run with: node --env-file=.env.local ...");
  process.exit(1);
}
if (process.env.RATE_LIMIT_DISABLED !== "true") {
  console.error("Needs RATE_LIMIT_DISABLED=true in .env.local (restart npm run dev after adding it).");
  process.exit(1);
}
const BASE = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/** Manila wall-clock hour on a day `dayOffset` days from now (hours 8-21). */
function slotAt(dayOffset, manilaHour) {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + dayOffset, manilaHour - 8));
}

async function seed(cutoffHours) {
  const tag = randomBytes(4).toString("hex");
  const { data: u, error: ue } = await admin.auth.admin.createUser({
    email: `takda-life-${tag}@takda.test`,
    password: randomBytes(16).toString("hex"),
    email_confirm: true,
  });
  if (ue) throw ue;
  const slug = `ltest-${tag}`;
  const { data: b, error: be } = await admin
    .from("businesses")
    .insert({ created_by: u.user.id, name: "Lifecycle Test", slug, cancel_cutoff_hours: cutoffHours })
    .select("id")
    .single();
  if (be) throw be;
  const { data: r, error: re } = await admin
    .from("resources")
    .insert({ business_id: b.id, name: "Test Court" })
    .select("id")
    .single();
  if (re) throw re;
  const hours = Array.from({ length: 7 }, (_, weekday) => ({
    business_id: b.id,
    weekday,
    open_time: "08:00",
    close_time: "22:00",
    close_day_offset: 0,
  }));
  const { error: he } = await admin.from("opening_hours").insert(hours);
  if (he) throw he;
  return { userId: u.user.id, businessId: b.id, resourceId: r.id, slug };
}

async function cleanup(ctx) {
  await admin.from("businesses").delete().eq("id", ctx.businessId);
  await admin.auth.admin.deleteUser(ctx.userId);
}

async function book(ctx, start, email) {
  const res = await fetch(`${BASE}/api/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": randomUUID() },
    body: JSON.stringify({
      businessSlug: ctx.slug,
      resourceId: ctx.resourceId,
      start: start.toISOString(),
      durationMinutes: 60,
      customerName: "Lifecycle Tester",
      customerEmail: email,
      honeypot: "",
    }),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

const post = async (path, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null };
};

/** Waits for the email attempt, which runs after the response is sent. */
async function waitForLog(ctx, template, bookingId) {
  for (let i = 0; i < 40; i++) {
    let q = admin.from("notification_log").select("template,status,error").eq("business_id", ctx.businessId).eq("template", template);
    if (bookingId) q = q.eq("booking_id", bookingId);
    const { data } = await q;
    if (data && data.length) return data[0];
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

const results = [];
const check = (name, pass, detail) => {
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

function parseManageUrl(url) {
  const m = /\/manage\/([0-9A-Z]{8})#token=([\w-]+)$/.exec(url ?? "");
  return m ? { code: m[1], token: m[2] } : null;
}

async function main() {
  console.log("Takda lifecycle tests\n");
  let ctx = await seed(12);
  try {
    const email = `life-${randomBytes(3).toString("hex")}@example.com`;
    const start = slotAt(3, 10);

    const a = await book(ctx, start, email);
    const link = parseManageUrl(a.json?.manageUrl);
    check("booking created with a manage link in the URL fragment", a.status === 201 && !!link, `status=${a.status}`);
    if (!link) throw new Error("no manage link; cannot continue");

    const pub = await fetch(`${BASE}/api/bookings/${link.code}/public`).then((r) => r.json());
    const keys = Object.keys(pub).sort().join(",");
    check(
      "public status exposes only the allowed fields",
      keys === "businessName,end,resourceName,start,status,timezone",
      keys
    );

    const { data: row } = await admin.from("bookings").select("id,manage_token_hash").eq("code", link.code).single();
    check("only a hash of the token is stored", !!row && row.manage_token_hash !== link.token && row.manage_token_hash?.length === 64);

    const log = await waitForLog(ctx, "booking_confirmed", row.id);
    check("confirmation attempt is logged", !!log, log ? `${log.status}${log.error ? `: ${log.error}` : ""}` : "no row after 20 s");

    const wrong = await post(`/api/bookings/${link.code}/cancel`, { manageToken: randomBytes(32).toString("base64url") });
    check("cancel with a wrong token is refused (404)", wrong.status === 404 && wrong.json?.error === "NOT_FOUND", `status=${wrong.status}`);

    const ok = await post(`/api/bookings/${link.code}/cancel`, { manageToken: link.token });
    check("cancel with the right token succeeds", ok.status === 200 && ok.json?.status === "cancelled", `status=${ok.status}`);

    const { data: after } = await admin
      .from("bookings")
      .select("status,cancel_reason,cancelled_at,manage_token_hash")
      .eq("code", link.code)
      .single();
    check(
      "booking is cancelled, audited, and the token hash is cleared",
      after?.status === "cancelled" && after.cancel_reason === "customer" && !!after.cancelled_at && after.manage_token_hash === null
    );

    const again = await post(`/api/bookings/${link.code}/cancel`, { manageToken: link.token });
    check("the same link cannot be used twice (404)", again.status === 404, `status=${again.status}`);

    const clog = await waitForLog(ctx, "booking_cancelled", row.id);
    check("cancellation attempt is logged", !!clog, clog ? clog.status : "no row after 20 s");

    const b = await book(ctx, start, email);
    check("the slot is free again after cancelling", b.status === 201, `status=${b.status}`);

    const known = await post("/api/bookings/recover", { businessSlug: ctx.slug, email });
    const unknown = await post("/api/bookings/recover", { businessSlug: ctx.slug, email: "nobody-here@example.com" });
    check(
      "recover answers 200 with an empty body whether or not bookings exist",
      known.status === 200 && known.text === "" && unknown.status === 200 && unknown.text === "",
      `known=${known.status}, unknown=${unknown.status}`
    );
    const rlog = await waitForLog(ctx, "booking_recovery", null);
    check("recovery email attempt is logged for the known address", !!rlog, rlog ? rlog.status : "no row after 20 s");
    const { data: rec } = await admin.from("notification_log").select("to_address").eq("template", "booking_recovery").eq("business_id", ctx.businessId);
    check("nothing is sent for an unknown address", (rec ?? []).every((r) => r.to_address === email), `rows=${rec?.length}`);

    const oldLink = await post(`/api/bookings/${parseManageUrl(b.json.manageUrl).code}/cancel`, {
      manageToken: parseManageUrl(b.json.manageUrl).token,
    });
    check("recovery replaced the old token", oldLink.status === 404, `status=${oldLink.status}`);
  } finally {
    await cleanup(ctx);
  }

  ctx = await seed(24 * 10);
  try {
    const a = await book(ctx, slotAt(3, 12), `life-${randomBytes(3).toString("hex")}@example.com`);
    const link = parseManageUrl(a.json?.manageUrl);
    const r = await post(`/api/bookings/${link.code}/cancel`, { manageToken: link.token });
    check("cancel after the cutoff is refused with CANCEL_CUTOFF_PASSED", r.status === 422 && r.json?.error === "CANCEL_CUTOFF_PASSED", `status=${r.status}`);
    const { data } = await admin.from("bookings").select("status").eq("code", link.code).single();
    check("a refused cancel leaves the booking confirmed", data?.status === "confirmed");
  } finally {
    await cleanup(ctx);
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\n${failed === 0 ? "All checks passed." : `${failed} check(s) FAILED.`}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("Test run crashed:", e);
  process.exit(1);
});
