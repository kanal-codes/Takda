import type { Metadata } from "next";
import { connection } from "next/server";
import BlackoutManager from "@/components/dashboard/BlackoutManager";
import OwnersOnly from "@/components/dashboard/OwnersOnly";
import Shell from "@/components/dashboard/Shell";
import { utcToLocalDate } from "@/lib/availability/tz";
import { parseRange } from "@/lib/booking/range";
import { dateKey } from "@/lib/calendar/format";
import { loadDashboard } from "@/lib/dashboard/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { describeBlackout } from "@/lib/venue/blackout";

export const metadata: Metadata = { title: "Closures", robots: { index: false } };

export default async function BlackoutsPage({ searchParams }: PageProps<"/dashboard/blackouts">) {
  await connection();
  const sp = await searchParams;
  const ctx = await loadDashboard(typeof sp.b === "string" ? sp.b : undefined);
  if (!ctx.current) return <OwnersOnly />;
  const current = ctx.current;

  if (current.role !== "owner") {
    return <Shell ctx={{ ...ctx, current }} active="closures"><OwnersOnly /></Shell>;
  }

  const admin = createAdminClient();
  const [{ data: rows }, { data: res }] = await Promise.all([
    admin.from("blackout_dates").select("id,resource_id,during,reason").eq("business_id", current.id),
    admin.from("resources").select("id,name").eq("business_id", current.id).eq("active", true).order("name"),
  ]);
  const resources = (res ?? []) as { id: string; name: string }[];
  const names = new Map(resources.map((r) => [r.id, r.name]));
  const now = new Date().getTime();

  const items = ((rows ?? []) as { id: string; resource_id: string | null; during: string; reason: string | null }[])
    .map((r) => ({ ...r, range: parseRange(r.during) }))
    .filter((r) => r.range.end.getTime() > now)
    .sort((a, b) => a.range.start.getTime() - b.range.start.getTime())
    .slice(0, 100)
    .map((r) => ({
      id: r.id,
      label: describeBlackout(r.range.start, r.range.end, current.timezone),
      where: r.resource_id ? (names.get(r.resource_id) ?? "One item") : "Everything",
      reason: r.reason,
    }));

  return (
    <Shell ctx={{ ...ctx, current }} active="closures">
      <h2 className="mb-6 text-xl font-semibold">Closures</h2>
      <BlackoutManager
        slug={current.slug}
        todayKey={dateKey(utcToLocalDate(new Date(), current.timezone))}
        resources={resources}
        items={items}
      />
    </Shell>
  );
}
