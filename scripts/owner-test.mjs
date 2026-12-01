// Takda owner-tools test (PRD O1 to O4, O9).
//
//   npm run test:owner
//
// Needs `npm run dev` running. Signs in as throwaway users through the real
// auth API, creates and edits a venue through the dashboard API, adds a
// closure, then runs the staff invite, claim and revoke cycle. Deletes
// everything at the end. The invite step sends one email through Brevo to a
// takda.test address; a failed send is logged and accepted.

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
const manilaDate = (d) => new Date(d.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);

async function login(email, password) {
  const client = createClient(url, anon, opts);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const value = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url");
  return value.match(/.{1,3000}/g).map((c, i) => `sb-${ref}-auth-token.${i}=${c}`).join("; ");
}

async function call(method, path, { cookie, body, idem } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...(idem ? { "idempotency-key": idem } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* html */ }
  return { status: res.status, json, text };
}

const results = [];
const check = (name, pass, detail) => {
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const weekOf = (open, close) => Array.from({ length: 7 }, () => [{ open, close }]);
const rules = {
  slotMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 240, leadMinutes: 60,
  maxAdvanceDays: 30, cancelCutoffHours: 12, bufferMinutes: 0, maxActivePerEmail: 3,
};

async function findUserId(email) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  return data?.users?.find((u) => u.email === email)?.id ?? null;
}

async function main() {
  console.log("Takda owner-tools tests\n");
  const tag = randomBytes(4).toString("hex");
  const pw = randomBytes(12).toString("hex");
  const slug = `otest-${tag}`;
  const venueName = `Owner Test ${tag}`;
  const created = { users: [], businessIds: [] };
  const mk = async (label, canCreateVenue = false) => {
    const { data, error } = await admin.auth.admin.createUser({
      email: `takda-${label}-${tag}@takda.test`, password: pw, email_confirm: true,
      ...(canCreateVenue ? { app_metadata: { can_create_venue: true } } : {}),
    });
    if (error) throw error;
    created.users.push(data.user.id);
    return { id: data.user.id, email: data.user.email };
  };

  try {
    const owner = await mk("owner", true);
    const ownerCookie = await login(owner.email, pw);

    const payload = {
      name: venueName, slug, category: "court", description: "Test", address: "Somewhere",
      rules, hours: weekOf("08:00", "22:00"),
      resources: [{ name: "Court 1", hours: null }, { name: "Court 2", hours: null }],
      services: [],
    };

    const noSession = await call("POST", "/api/dashboard/venues", { body: payload });
    check("creating a venue without a session is refused (401)", noSession.status === 401, `status=${noSession.status}`);

    // D10: signed in is not enough to create a venue
    const outsider = await mk("outsider");
    const outsiderCookie = await login(outsider.email, pw);
    const blocked = await call("POST", "/api/dashboard/venues", { cookie: outsiderCookie, body: payload });
    check("an account that is not an owner cannot create a venue (403 FORBIDDEN_NOT_OWNER)", blocked.status === 403 && blocked.json?.error === "FORBIDDEN_NOT_OWNER", `status=${blocked.status}, error=${blocked.json?.error}`);
    const outsiderClient = createClient(url, anon, opts);
    await outsiderClient.auth.signInWithPassword({ email: outsider.email, password: pw });
    const direct = await outsiderClient.from("businesses").insert({ created_by: outsider.id, name: "Direct", slug: `direct-${tag}` });
    check("inserting a venue straight through the Data API is refused (needs migration 20261201000000)", !!direct.error && direct.error.code === "42501", direct.error?.code ?? "no error");
    const { count: directCount } = await admin.from("businesses").select("id", { count: "exact", head: true }).eq("slug", `direct-${tag}`);
    check("nothing was created by the refused direct insert", directCount === 0);
    const newPage = await call("GET", "/dashboard/new", { cookie: outsiderCookie });
    check("the new-venue page tells a non-owner it is for owners", newPage.status === 200 && newPage.text.includes("Venue owners only"), `status=${newPage.status}`);

    const bad = await call("POST", "/api/dashboard/venues", { cookie: ownerCookie, body: { ...payload, slug: "Bad Slug", rules: { ...rules, minDurationMinutes: 45 } } });
    check("an invalid configuration is refused with a list of problems (422)", bad.status === 422 && Array.isArray(bad.json?.errors) && bad.json.errors.length >= 2, `status=${bad.status}`);

    const made = await call("POST", "/api/dashboard/venues", { cookie: ownerCookie, body: payload });
    check("owner creates a venue (201)", made.status === 201 && made.json?.slug === slug, `status=${made.status}`);
    const { data: biz } = await admin.from("businesses").select("id,created_by").eq("slug", slug).single();
    if (biz) created.businessIds.push(biz.id);
    const { data: mem } = await admin.from("business_members").select("role").eq("business_id", biz.id).eq("user_id", owner.id).maybeSingle();
    check("the creator is made owner by the database trigger", mem?.role === "owner");
    const { count: hourRows } = await admin.from("opening_hours").select("id", { count: "exact", head: true }).eq("business_id", biz.id);
    const { count: resCount } = await admin.from("resources").select("id", { count: "exact", head: true }).eq("business_id", biz.id);
    check("resources and 7 days of hours were saved", resCount === 2 && hourRows === 7, `resources=${resCount}, hours=${hourRows}`);

    const dup = await call("POST", "/api/dashboard/venues", { cookie: ownerCookie, body: payload });
    check("a taken web address is refused (409 SLUG_TAKEN)", dup.status === 409 && dup.json?.error === "SLUG_TAKEN", `status=${dup.status}`);
    const { count: after } = await admin.from("businesses").select("id", { count: "exact", head: true }).eq("slug", slug);
    check("the refused create left nothing behind", after === 1);

    const { data: res0 } = await admin.from("resources").select("id,name").eq("business_id", biz.id).order("name");
    const court1 = res0.find((r) => r.name === "Court 1");
    const edit = {
      ...payload,
      hours: weekOf("09:00", "21:00"),
      resources: [
        { id: court1.id, name: "Court A", hours: null },
        { name: "Court 3", hours: weekOf("10:00", "12:00") },
      ],
      services: [{ name: "One hour", durationMinutes: 60, pricePhp: 200 }],
    };
    const put = await call("PUT", `/api/dashboard/venues/${slug}`, { cookie: ownerCookie, body: edit });
    check("owner saves changes (200)", put.status === 200, `status=${put.status}`);
    const { data: res1 } = await admin.from("resources").select("id,name,active").eq("business_id", biz.id);
    const active = res1.filter((r) => r.active).map((r) => r.name).sort().join(",");
    const court2 = res1.find((r) => r.name === "Court 2");
    check("rename and add worked, the removed item is deactivated not deleted", active === "Court 3,Court A" && court2 && court2.active === false, active);
    const { data: hours1 } = await admin.from("opening_hours").select("resource_id,open_time").eq("business_id", biz.id);
    const biz9 = hours1.filter((h) => h.resource_id === null && h.open_time.startsWith("09:00")).length;
    const own = hours1.filter((h) => h.resource_id !== null).length;
    check("business hours were replaced and the override was saved", hours1.length === 14 && biz9 === 7 && own === 7, `rows=${hours1.length}`);
    const { count: svc } = await admin.from("services").select("id", { count: "exact", head: true }).eq("business_id", biz.id).eq("active", true);
    check("the new service was saved", svc === 1);

    const court3 = res1.find((r) => r.name === "Court 3");
    const courtA = res1.find((r) => r.name === "Court A");
    const day = slotAt(4, 10);
    const blackout = await call("POST", "/api/dashboard/blackouts", {
      cookie: ownerCookie,
      body: { businessSlug: slug, resourceId: null, fromDate: manilaDate(day), toDate: manilaDate(day), allDay: true, reason: "Test" },
    });
    check("owner adds an all-day closure (201)", blackout.status === 201, `status=${blackout.status}`);
    const av = await call("GET", `/api/availability?resourceId=${courtA.id}&from=${manilaDate(day)}`);
    const slot = av.json?.slots?.find((s) => s.start === day.toISOString());
    check("the closure shows as blocked on the calendar", slot?.state === "blocked", slot?.state);
    const inside = await call("POST", "/api/bookings", {
      cookie: ownerCookie, idem: randomUUID(),
      body: { businessSlug: slug, resourceId: courtA.id, start: day.toISOString(), durationMinutes: 60, customerName: "Caller", customerPhone: "0917 000 0000", honeypot: "" },
    });
    check("booking inside the closure is refused (422 BLACKOUT)", inside.status === 422 && inside.json?.error === "BLACKOUT", `status=${inside.status}, error=${inside.json?.error}`);
    const del = await call("DELETE", "/api/dashboard/blackouts", { cookie: ownerCookie, body: { businessSlug: slug, id: blackout.json.id } });
    const av2 = await call("GET", `/api/availability?resourceId=${courtA.id}&from=${manilaDate(day)}`);
    check("removing the closure frees the slot", del.status === 200 && av2.json?.slots?.find((s) => s.start === day.toISOString())?.state === "available");

    const booked = await call("POST", "/api/bookings", {
      cookie: ownerCookie, idem: randomUUID(),
      body: { businessSlug: slug, resourceId: courtA.id, start: slotAt(5, 10).toISOString(), durationMinutes: 60, customerName: "Caller", customerPhone: "0917 000 0000", honeypot: "" },
    });
    const code = booked.json?.code;
    check("staff booking for the later checks was created (201)", booked.status === 201 && !!code, `status=${booked.status}, error=${booked.json?.error}`);

    const staffEmail = `takda-staff-${tag}@takda.test`;
    const inv = await call("POST", "/api/dashboard/staff", { cookie: ownerCookie, body: { businessSlug: slug, email: staffEmail.toUpperCase() } });
    check("owner invites staff (201)", inv.status === 201 && typeof inv.json?.emailed === "boolean", `status=${inv.status}, emailed=${inv.json?.emailed}`);
    const { data: invRow } = await admin.from("staff_invites").select("id,email,accepted_at").eq("business_id", biz.id).maybeSingle();
    check("the invite is stored lowercased and pending", invRow?.email === staffEmail && invRow.accepted_at === null);
    const { data: log } = await admin.from("notification_log").select("template,status").eq("business_id", biz.id).eq("template", "staff_invite");
    check("the invite email attempt is logged", (log?.length ?? 0) >= 1, log?.[0]?.status);

    const staffId = await findUserId(staffEmail);
    check("an account was prepared for the invited person", !!staffId);
    if (!staffId) throw new Error("no staff user");
    created.users.push(staffId);
    await admin.auth.admin.updateUserById(staffId, { password: pw });

    const staffCookie = await login(staffEmail, pw);
    const page = await call("GET", `/dashboard/day?b=${slug}`, { cookie: staffCookie });
    check("opening the dashboard claims the invite and shows the venue", page.status === 200 && page.text.includes(venueName), `status=${page.status}`);
    const { data: m2 } = await admin.from("business_members").select("role").eq("business_id", biz.id).eq("user_id", staffId).maybeSingle();
    const { data: invAfter } = await admin.from("staff_invites").select("accepted_at").eq("business_id", biz.id).eq("email", staffEmail).maybeSingle();
    check("membership was created as staff and the invite marked accepted", m2?.role === "staff" && !!invAfter?.accepted_at);

    const staffBlackout = await call("POST", "/api/dashboard/blackouts", {
      cookie: staffCookie, body: { businessSlug: slug, fromDate: manilaDate(day), toDate: manilaDate(day), allDay: true },
    });
    check("staff cannot add closures (403 FORBIDDEN_NOT_OWNER)", staffBlackout.status === 403 && staffBlackout.json?.error === "FORBIDDEN_NOT_OWNER", `status=${staffBlackout.status}`);
    const staffSave = await call("PUT", `/api/dashboard/venues/${slug}`, { cookie: staffCookie, body: edit });
    check("staff cannot change settings (403)", staffSave.status === 403, `status=${staffSave.status}`);
    const staffInvite = await call("POST", "/api/dashboard/staff", { cookie: staffCookie, body: { businessSlug: slug, email: "x@example.com" } });
    check("staff cannot invite others (403)", staffInvite.status === 403, `status=${staffInvite.status}`);
    const settings = await call("GET", `/dashboard/settings?b=${slug}`, { cookie: staffCookie });
    check("staff see Owners only on the settings page", settings.status === 200 && settings.text.includes("Owners only"));

    const again = await call("POST", "/api/dashboard/staff", { cookie: ownerCookie, body: { businessSlug: slug, email: staffEmail } });
    check("inviting an existing staff member is refused (409)", again.status === 409 && again.json?.error === "ALREADY_MEMBER", `status=${again.status}`);

    const revOwner = await call("DELETE", "/api/dashboard/staff", { cookie: ownerCookie, body: { businessSlug: slug, kind: "member", id: owner.id } });
    check("an owner cannot be removed (409)", revOwner.status === 409, `status=${revOwner.status}`);

    const revoke = await call("DELETE", "/api/dashboard/staff", { cookie: ownerCookie, body: { businessSlug: slug, kind: "member", id: staffId } });
    check("owner revokes the staff member (200)", revoke.status === 200, `status=${revoke.status}`);
    const { data: m3 } = await admin.from("business_members").select("role").eq("business_id", biz.id).eq("user_id", staffId).maybeSingle();
    check("the membership is gone", m3 === null);
    const cancelAfter = await call("POST", `/api/bookings/${code}/transition`, { cookie: staffCookie, body: { action: "cancel" } });
    check("access ended immediately (403 on a staff action)", cancelAfter.status === 403 && cancelAfter.json?.error === "FORBIDDEN_NOT_MEMBER", `status=${cancelAfter.status}, error=${cancelAfter.json?.error}`);
    const { data: invGone } = await admin.from("staff_invites").select("id").eq("business_id", biz.id).eq("email", staffEmail).maybeSingle();
    check("the old invite row was removed so a fresh invite works", invGone === null);

    // D11: payment details are owner-only and never public
    const pay = { methods: [{ method: "gcash", label: "", accountName: "Test Owner", accountNumber: "0917 000 0000" }, { method: "bank", label: "Test Bank", accountName: "Test Owner", accountNumber: "1234-5678" }], notes: "Send a screenshot." };
    const paySaved = await call("PUT", `/api/dashboard/venues/${slug}/payment`, { cookie: ownerCookie, body: pay });
    check("owner saves payment details (200)", paySaved.status === 200, `status=${paySaved.status}, error=${paySaved.json?.error}`);
    const { data: payRow } = await admin.from("businesses").select("payment_methods,payment_notes").eq("id", biz.id).single();
    check("the payment methods and notes were stored", payRow?.payment_methods?.length === 2 && payRow?.payment_notes === "Send a screenshot.");
    const payBad = await call("PUT", `/api/dashboard/venues/${slug}/payment`, { cookie: ownerCookie, body: { methods: [{ method: "paypal", accountName: "x", accountNumber: "1" }], notes: "" } });
    check("an unknown method is refused (422)", payBad.status === 422 && payBad.json?.error === "INVALID_INPUT", `status=${payBad.status}`);
    const payStaff = await call("PUT", `/api/dashboard/venues/${slug}/payment`, { cookie: staffCookie, body: pay });
    const payNone = await call("PUT", `/api/dashboard/venues/${slug}/payment`, { body: pay });
    check("payment details cannot be changed by staff or without a session", payNone.status === 401 && payStaff.status === 403, `staff=${payStaff.status}, none=${payNone.status}`);
    const payPage = await call("GET", `/dashboard/payment-details?b=${slug}`, { cookie: ownerCookie });
    check("the payment details page shows the saved account name", payPage.status === 200 && payPage.text.includes("Test Owner"), `status=${payPage.status}`);
    const pub = await call("GET", `/v/${slug}`);
    check("the public venue page does not show payment details", pub.status === 200 && !pub.text.includes("0917 000 0000") && !pub.text.includes("Test Bank"));

    const other = `takda-other-${tag}@takda.test`;
    await call("POST", "/api/dashboard/staff", { cookie: ownerCookie, body: { businessSlug: slug, email: other } });
    const { data: pending } = await admin.from("staff_invites").select("id").eq("business_id", biz.id).eq("email", other).maybeSingle();
    const cancelInvite = await call("DELETE", "/api/dashboard/staff", { cookie: ownerCookie, body: { businessSlug: slug, kind: "invite", id: pending?.id } });
    const { data: pendingAfter } = await admin.from("staff_invites").select("id").eq("business_id", biz.id).eq("email", other).maybeSingle();
    check("a pending invite can be cancelled", cancelInvite.status === 200 && pendingAfter === null, `status=${cancelInvite.status}`);
    const otherId = await findUserId(other);
    if (otherId) created.users.push(otherId);
    void court3;
  } finally {
    for (const id of created.businessIds) await admin.from("businesses").delete().eq("id", id);
    for (const id of created.users) await admin.auth.admin.deleteUser(id);
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\n${failed === 0 ? "All checks passed." : `${failed} check(s) FAILED.`}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("Test run crashed:", e);
  process.exit(1);
});
