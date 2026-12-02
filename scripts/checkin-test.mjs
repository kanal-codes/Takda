// Takda QR check-in test (PRD section 12, QR-1 to QR-5, S1, S2).
//
//   npm run test:checkin
//
// Needs `npm run dev` running. No rate-limit flag needed. Creates a throwaway
// owner, an outsider and a venue with bookings at chosen times, signs in
// through the real auth API, calls the real routes and pages, then deletes
// everything.

import { randomBytes } from "node:crypto";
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
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const newCode = () => Array.from(randomBytes(8), (b) => ALPHABET[b & 31]).join("");

async function login(email, password) {
  const client = createClient(url, anon, opts);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const value = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url");
  return value.match(/.{1,3000}/g).map((c, i) => `sb-${ref}-auth-token.${i}=${c}`).join("; ");
}

async function call(method, path, { cookie, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString("utf8");
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* html or image */ }
  return { status: res.status, json, text, buf, type: res.headers.get("content-type") };
}

const results = [];
const check = (name, pass, detail) => {
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function main() {
  console.log("Takda check-in tests\n");
  const tag = randomBytes(4).toString("hex");
  const pw = randomBytes(12).toString("hex");
  const users = [];
  const mk = async (label) => {
    const { data, error } = await admin.auth.admin.createUser({ email: `takda-${label}-${tag}@takda.test`, password: pw, email_confirm: true });
    if (error) throw error;
    users.push(data.user.id);
    return { id: data.user.id, email: data.user.email };
  };
  const owner = await mk("owner");
  const outsider = await mk("outsider");
  let businessId;

  try {
    const { data: b, error: be } = await admin.from("businesses").insert({ created_by: owner.id, name: `Checkin Test ${tag}`, slug: `ctest-${tag}` }).select("id").single();
    if (be) throw be;
    businessId = b.id;

    // One resource per booking, so the exclusion constraint never gets in the way.
    let n = 0;
    const booking = async (startMin, durMin, status = "confirmed") => {
      const { data: r } = await admin.from("resources").insert({ business_id: businessId, name: `Court ${++n}` }).select("id").single();
      const start = new Date(Date.now() + startMin * 60_000);
      const end = new Date(start.getTime() + durMin * 60_000);
      const code = newCode();
      const { error } = await admin.from("bookings").insert({
        business_id: businessId, resource_id: r.id, customer_name: "Walk Through Tester", customer_phone: "09170000000",
        during: `[${start.toISOString()},${end.toISOString()})`, status, source: "staff", code, created_by: owner.id,
      });
      if (error) throw error;
      return code;
    };
    const dbRow = async (code) => (await admin.from("bookings").select("status,checked_in_at,checked_in_by").eq("code", code).single()).data;

    const ownerCookie = await login(owner.email, pw);
    const outsiderCookie = await login(outsider.email, pw);
    const checkIn = (code, cookie) => call("POST", "/api/checkin", { cookie, body: { code } });

    // Access and input
    const early = await booking(180, 60);
    check("checking in without a session is refused (401)", (await checkIn(early)).status === 401);
    const badCode = await checkIn("abc", ownerCookie);
    check("a malformed code is refused (422)", badCode.status === 422 && badCode.json?.error === "INVALID_INPUT", `status=${badCode.status}`);
    const unknown = await checkIn(newCode(), ownerCookie);
    check("an unknown code is refused (404)", unknown.status === 404, `status=${unknown.status}`);
    const notMember = await checkIn(early, outsiderCookie);
    check("a signed-in non-member cannot check in (403 FORBIDDEN_NOT_MEMBER)", notMember.status === 403 && notMember.json?.error === "FORBIDDEN_NOT_MEMBER", `status=${notMember.status}`);

    // Window rules
    const tooEarly = await checkIn(early, ownerCookie);
    check("before the window it is refused with the opening time (409 too_early)", tooEarly.status === 409 && tooEarly.json?.reason === "too_early" && !!tooEarly.json?.opensAt, `status=${tooEarly.status}, reason=${tooEarly.json?.reason}`);
    check("a refused check-in leaves the booking confirmed", (await dbRow(early)).status === "confirmed");

    const inWindow = await booking(20, 60);
    const ok = await checkIn(inWindow, ownerCookie);
    check("inside the window it succeeds (200)", ok.status === 200 && ok.json?.status === "checked_in", `status=${ok.status}`);
    const row = await dbRow(inWindow);
    check("check-in records the time and the staff user (QR-5)", row.status === "checked_in" && !!row.checked_in_at && row.checked_in_by === owner.id);
    check("the response names the customer for staff", ok.json?.booking?.customerName === "Walk Through Tester");
    const again = await checkIn(inWindow, ownerCookie);
    check("a repeat scan says already checked in (409)", again.status === 409 && again.json?.reason === "already_checked_in", `reason=${again.json?.reason}`);

    const ongoing = await booking(-10, 60);
    check("a booking that already started can be checked in (200)", (await checkIn(ongoing, ownerCookie)).status === 200);
    const ended = await booking(-120, 60);
    const endedRes = await checkIn(ended, ownerCookie);
    check("after the booking ended it is refused (409 ended)", endedRes.status === 409 && endedRes.json?.reason === "ended", `reason=${endedRes.json?.reason}`);
    const cancelled = await booking(20, 60, "cancelled");
    const cancelledRes = await checkIn(cancelled, ownerCookie);
    check("a cancelled booking is refused (409 cancelled)", cancelledRes.status === 409 && cancelledRes.json?.reason === "cancelled", `reason=${cancelledRes.json?.reason}`);
    const pending = await booking(20, 60, "pending");
    const pendingRes = await checkIn(pending, ownerCookie);
    check("a pending request is refused (409 not_confirmed)", pendingRes.status === 409 && pendingRes.json?.reason === "not_confirmed", `reason=${pendingRes.json?.reason}`);

    const race = await booking(10, 60);
    const [r1, r2] = await Promise.all([checkIn(race, ownerCookie), checkIn(race, ownerCookie)]);
    const statuses = [r1.status, r2.status].sort();
    check("two scans at the same moment: exactly one succeeds", statuses[0] === 200 && statuses[1] === 409, `statuses=${statuses}`);

    // Public page (QR-2, QR-3)
    const fresh = await booking(5, 60);
    const pub = await call("GET", `/checkin/${fresh}`);
    check("the check-in page loads logged out (200)", pub.status === 200, `status=${pub.status}`);
    check("it shows venue, resource and status", pub.text.includes(`Checkin Test ${tag}`) && pub.text.includes("Booked"));
    check("it never shows the customer's name or phone to the public", !pub.text.includes("Walk Through Tester") && !pub.text.includes("09170000000"));
    const staffView = await call("GET", `/checkin/${fresh}`, { cookie: ownerCookie });
    check("signed-in staff see the customer's name and the Check in button", staffView.status === 200 && staffView.text.includes("Walk Through Tester") && staffView.text.includes("Check in"));
    const outsiderView = await call("GET", `/checkin/${fresh}`, { cookie: outsiderCookie });
    check("a signed-in non-member sees the public view only", outsiderView.status === 200 && !outsiderView.text.includes("Walk Through Tester"));
    const missing = await call("GET", `/checkin/${newCode()}`);
    check("an unknown code shows the not-found page (404)", missing.status === 404, `status=${missing.status}`);

    // QR image (QR-1)
    const qr = await call("GET", `/api/bookings/${fresh}/qr.png`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    check("the QR image is a PNG (200)", qr.status === 200 && qr.type === "image/png" && qr.buf.subarray(0, 8).equals(png), `status=${qr.status}, type=${qr.type}`);
    const qrBad = await call("GET", "/api/bookings/nope/qr.png");
    check("a malformed code gets no image (404)", qrBad.status === 404);

    // Scanner page and no-show (S1, S2)
    const scanner = await call("GET", `/dashboard/checkin?b=ctest-${tag}`, { cookie: ownerCookie });
    check("the scanner page loads for staff", scanner.status === 200 && scanner.text.includes("Point the camera"), `status=${scanner.status}`);
    const needsLogin = await call("GET", "/dashboard/checkin");
    check("the scanner page sends a visitor to sign in", needsLogin.status === 307 || needsLogin.status === 308, `status=${needsLogin.status}`);

    const past = await booking(-150, 60);
    const noShow = await call("POST", `/api/bookings/${past}/transition`, { cookie: ownerCookie, body: { action: "no_show" } });
    check("staff mark a finished, unattended booking as no-show (200)", noShow.status === 200 && (await dbRow(past)).status === "no_show", `status=${noShow.status}`);
    const noShowEarly = await call("POST", `/api/bookings/${early}/transition`, { cookie: ownerCookie, body: { action: "no_show" } });
    check("a no-show before the booking ends is refused (409)", noShowEarly.status === 409, `status=${noShowEarly.status}`);
  } finally {
    if (businessId) await admin.from("businesses").delete().eq("id", businessId);
    for (const id of users) await admin.auth.admin.deleteUser(id);
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\n${failed === 0 ? "All checks passed." : `${failed} check(s) FAILED.`}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("Test run crashed:", e);
  process.exit(1);
});
