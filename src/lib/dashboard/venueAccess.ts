import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Who may create a venue (Site Needs D10). Registration is for customers, so
 * "signed in" is not enough: the account must either already own a venue or
 * carry `can_create_venue: true` in app_metadata. app_metadata can only be
 * written with the service role (see `npm run grant-owner`), never by the
 * user, unlike user_metadata.
 */
export function mayCreateVenue(appMetadata: unknown, ownsAVenue: boolean): boolean {
  if (ownsAVenue) return true;
  return (
    typeof appMetadata === "object" &&
    appMetadata !== null &&
    (appMetadata as Record<string, unknown>).can_create_venue === true
  );
}

/* Server-side check for API routes, from authoritative data (not the JWT). */
export async function userMayCreateVenue(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data: owned } = await admin
    .from("business_members")
    .select("business_id")
    .eq("user_id", userId)
    .eq("role", "owner")
    .limit(1);
  if (owned && owned.length > 0) return true;
  const { data } = await admin.auth.admin.getUserById(userId);
  return mayCreateVenue(data?.user?.app_metadata, false);
}
