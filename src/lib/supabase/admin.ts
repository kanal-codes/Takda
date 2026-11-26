import "server-only";
import { createClient } from "@supabase/supabase-js";

// Service-role client. BYPASSES RLS. Use only in server routes, after
// validating input (public booking, cron, notification logging).
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
