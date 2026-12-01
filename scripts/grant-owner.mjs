// Lets an existing account create venues (or takes that away).
//
//   npm run grant-owner -- someone@example.com
//   npm run grant-owner -- someone@example.com --revoke
//
// Sets `can_create_venue` in the account's app_metadata, which only the
// service role can write. Accounts that already own a venue never need this.
// Needs SUPABASE_SERVICE_ROLE_KEY in .env.local. The person must already
// have an account (invite them as staff first, or create the user in the
// Supabase dashboard).

import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) {
  console.error("Missing Supabase env vars. Run with: node --env-file=.env.local ...");
  process.exit(1);
}
const email = process.argv[2]?.trim().toLowerCase();
const revoke = process.argv.includes("--revoke");
if (!email || email.startsWith("--")) {
  console.error("Usage: npm run grant-owner -- someone@example.com [--revoke]");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

let user = null;
for (let page = 1; page <= 20 && !user; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
  if (error) {
    console.error("Could not list users:", error.message);
    process.exit(1);
  }
  user = data.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (data.users.length < 200) break;
}
if (!user) {
  console.error(`No account for ${email}. Create or invite the account first.`);
  process.exit(1);
}

const { error } = await admin.auth.admin.updateUserById(user.id, {
  app_metadata: { ...user.app_metadata, can_create_venue: !revoke },
});
if (error) {
  console.error("Update failed:", error.message);
  process.exit(1);
}
console.log(`${email}: can create venues = ${!revoke}`);
