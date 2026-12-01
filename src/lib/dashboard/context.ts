import { cache } from "react";
import { redirect } from "next/navigation";
import { claimInvites } from "@/lib/staff/invites";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface DashboardBusiness {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  slot_minutes: number;
  min_duration_minutes: number;
  max_duration_minutes: number;
  role: "owner" | "staff";
}

export interface DashboardContext {
  email: string;
  businesses: DashboardBusiness[];
  current: DashboardBusiness | null;
}

const COLUMNS = "id,name,slug,timezone,slot_minutes,min_duration_minutes,max_duration_minutes";

/*
 * Data access layer for the dashboard. Every dashboard page calls this:
 * proxy.ts is only an optimistic check, the real one is here and RLS.
 */
export const loadDashboard = cache(async (slug: string | undefined): Promise<DashboardContext> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  if (auth.user.email && auth.user.email_confirmed_at) {
    await claimInvites(createAdminClient(), auth.user.id, auth.user.email);
  }

  const { data } = await supabase
    .from("business_members")
    .select(`role, businesses(${COLUMNS})`)
    .eq("user_id", auth.user.id);

  const businesses: DashboardBusiness[] = [];
  for (const m of (data ?? []) as unknown as { role: "owner" | "staff"; businesses: Omit<DashboardBusiness, "role"> | null }[]) {
    if (m.businesses) businesses.push({ ...m.businesses, role: m.role });
  }
  businesses.sort((a, b) => a.name.localeCompare(b.name));

  const current = businesses.find((b) => b.slug === slug) ?? businesses[0] ?? null;
  return { email: auth.user.email ?? "", businesses, current };
});

/* Keeps the chosen venue in dashboard links. */
export function dashHref(path: string, slug: string, params: Record<string, string> = {}): string {
  const q = new URLSearchParams({ b: slug, ...params });
  return `${path}?${q.toString()}`;
}
