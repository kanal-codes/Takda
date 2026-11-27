import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isMemberOf } from "./schedule";

/**
 * The signed-in user's id, or null. Never throws: a missing or expired
 * session simply means "customer path".
 */
export async function getSessionUserId(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

/** True only for a signed-in owner or staff member of this business. */
export async function isStaffOf(admin: SupabaseClient, businessId: string) {
  const userId = await getSessionUserId();
  if (!userId) return { staff: false, userId: null as string | null };
  const staff = await isMemberOf(admin, businessId, userId);
  return { staff, userId };
}
