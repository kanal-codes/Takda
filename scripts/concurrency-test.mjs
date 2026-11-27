// Takda integrity tests (PRD section 15).
//
//   node --env-file=.env.local scripts/concurrency-test.mjs db    # straight at the database
//   node --env-file=.env.local scripts/concurrency-test.mjs api   # through POST /api/bookings
//
// "api" needs `npm run dev` running and RATE_LIMIT_DISABLED=true in .env.local
// (otherwise the per-IP limit rejects most of the 50 requests, which is correct
// behaviour but not what this test measures). Remove that line afterwards.
//
// Each run creates a throwaway test user and venue, then deletes them.

import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const mode = process.argv[2] ?? "db";
if (mode !== "db" && mode !== "api") {
  console.error("Usage: concurrency-test.mjs [db|api]");
  process.exit(1);
}

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) {
  console.error("Missing Supabase env vars. Run with: node --env-file=.env.local ...");
  process.exit(1);
}
const BASE = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
if (mode === "api" && process.env.RATE_LIMIT_DISABLED !== "true") {
  console.error("API mode needs RATE_LIMIT_DISABLED=true in .env.local (restart npm run dev after adding it).");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const makeCode = () => Array.from(randomBytes(8), (b) => ALPHABET[b & 31]).join("");

/** Manila wall-clock hour on a day `dayOffset` days from now (hours 8-23 only). */
function slotAt(dayOffset, manilaHour) {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + dayOffset, manilaHour - 8));
}

async function seed(bufferMinutes) {
  const tag = randomBytes(4).toString("hex");
  const { data: u, error: ue } = await admin.auth.admin.createUser({
    email: `takda-test-${tag}@takda.test`,
    password: randomBytes(16).toString("hex"),
    email_confirm: true,
  });
  if (ue) throw ue;
  const slug = `ctest-${tag}`;
  const { data: b, error: be } = await admin
    .from("businesses")
    .insert({ created_by: u.user.id, name: "Concurrency Test", slug, buffer_minutes: bufferMinutes })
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
  return { userId: u.user.id, businessId: b.id, resourceId: r.id, slug, buffer: bufferMinutes };
}

async function cleanup(ctx) {
  await admin.from("businesses").delete().eq("id", ctx.businessId); // cascades bookings etc.
  await admin.auth.admin.deleteUser(ctx.userId);
}

/** One booking attempt -> "ok" | "conflict" | "error:..." */
async function book(ctx, start, minutes, i) {
  const end = new Date(start.getTime() + minutes * 60_000);
  if (mode === "db") {
    const { error } = await admin.from("bookings").insert({
      business_id: ctx.businessId,
      resource_id: ctx.resourceId,
      customer_name: `Tester ${i}`,
      during: `[${start.toISOString()},${end.toISOString()})`,
      buffer_minutes: ctx.buffer,
      code: makeCode(),
    });
    if (!error) return "ok";
    return error.code === "23P01" ? "conflict" : `error:${error.code}:${error.message}`;
  }
  const res = await fetch(`${BASE}/api/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": randomUUID() },
    body: JSON.stringify({
      businessSlug: ctx.slug,
      resourceId: ctx.resourceId,
      start: start.toISOString(),
      durationMinutes: minutes,
      customerName: `Tester ${i}`,
      customerEmail: `tester-${i}-${randomBytes(3).toString("hex")}@example.com`,
      honeypot: "",
    }),
  });
  if (res.status === 201) return "ok";
  if (res.status === 409) {
    const j = await res.json();
    return j.error === "SLOT_TAKEN" ? "conflict" : `error:409:${JSON.stringify(j)}`;
  }
  return `error:${res.status}:${await res.text()}`;
}

const results = [];
const check = (name, pass, detail) => {
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function main() {
  console.log(`Takda integrity tests, mode: ${mode}\n`);

  // 1. Double-booking integrity: 50 simultaneous requests for one slot
  let ctx = await seed(0);
  try {
    const slot = slotAt(3, 10);
    const outcomes = await Promise.all(Array.from({ length: 50 }, (_, i) => book(ctx, slot, 60, i)));
    const ok = outcomes.filter((o) => o === "ok").length;
    const conflict = outcomes.filter((o) => o === "conflict").length;
    const other = outcomes.filter((o) => o.startsWith("error"));
    check(
      "50 simultaneous requests, one slot: exactly 1 succeeds",
      ok === 1 && conflict === 49 && other.length === 0,
      `ok=${ok}, conflict=${conflict}, other=${other.length}`
    );
    if (other.length) console.log("      first unexpected result:", other[0]);
    const { count } = await admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("business_id", ctx.businessId);
    check("database holds exactly 1 booking for that slot", count === 1, `rows=${count}`);
  } finally {
    await cleanup(ctx);
  }

  // 2. Buffer integrity (60-minute turnover)
  ctx = await seed(60);
  try {
    const day = 3;
    const a = await book(ctx, slotAt(day, 10), 60, 1); // 10-11
    const b = await book(ctx, slotAt(day, 11), 60, 2); // 11-12: inside A's buffer
    const c = await book(ctx, slotAt(day, 9), 60, 3); // 09-10: its own buffer hits A
    const d = await book(ctx, slotAt(day, 12), 60, 4); // 12-13: exactly one buffer after A
    const e = await book(ctx, slotAt(day, 8), 60, 5); // 08-09: its buffer ends as A starts
    check("10-11 booked", a === "ok", a);
    check("11-12 rejected (inside the buffer after 10-11)", b === "conflict", b);
    check("09-10 rejected (its own buffer would hit 10-11)", c === "conflict", c);
    check("12-13 accepted (exactly one buffer later)", d === "ok", d);
    check("08-09 accepted (buffer ends exactly when 10-11 starts)", e === "ok", e);
  } finally {
    await cleanup(ctx);
  }

  const failed = results.filter((r) => !r).length;
  console.log(`\n${failed === 0 ? "All checks passed." : `${failed} check(s) FAILED.`}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("Test run crashed:", e);
  process.exit(1);
});
