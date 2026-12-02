import { utcToLocalDate } from "@/lib/availability/tz";
import { dateKey as toDateKey } from "@/lib/calendar/format";
import { dashHref, type DashboardContext } from "@/lib/dashboard/context";
import { createClient } from "@/lib/supabase/server";
import type { QuickAddProps } from "./QuickAdd";
import ShellFrame from "./ShellFrame";
import type { NavItem, NavKey } from "./shellTypes";

export type { NavKey } from "./shellTypes";

const TITLES: Record<NavKey, string> = {
  day: "Today",
  checkin: "Check-in",
  settings: "Settings",
  closures: "Closures",
  staff: "Staff",
  payment: "Payment details",
  new: "New venue",
};

/**
 * Dashboard shell (server part): works out the nav, the venue list and the
 * data "Add booking" needs, then hands plain data to the client frame, which
 * owns the sidebar, phone pill and menu sheet.
 *
 * `dayKey` is the day Add booking opens on (the day page passes the day it
 * is showing; elsewhere it is today at the venue).
 */
export default async function Shell({
  ctx,
  active,
  title,
  dayKey,
  children,
}: {
  ctx: DashboardContext & { current: NonNullable<DashboardContext["current"]> };
  active: NavKey;
  title?: string;
  dayKey?: string;
  children: React.ReactNode;
}) {
  const { current, businesses } = ctx;
  const owner = current.role === "owner";
  const slug = current.slug;

  const supabase = await createClient();
  const [resourcesRes, servicesRes] = await Promise.all([
    supabase.from("resources").select("id,name").eq("business_id", current.id).eq("active", true).order("name"),
    supabase
      .from("services")
      .select("id,name,duration_minutes")
      .eq("business_id", current.id)
      .eq("active", true)
      .order("duration_minutes"),
  ]);
  const resources = (resourcesRes.data ?? []) as { id: string; name: string }[];

  const addBooking: QuickAddProps | null =
    resources.length === 0
      ? null
      : {
          slug,
          timezone: current.timezone,
          slotMinutes: current.slot_minutes,
          minDurationMinutes: current.min_duration_minutes,
          maxDurationMinutes: current.max_duration_minutes,
          dateKey: dayKey ?? toDateKey(utcToLocalDate(new Date(), current.timezone)),
          resources,
          services: ((servicesRes.data ?? []) as { id: string; name: string; duration_minutes: number }[]).map((s) => ({
            id: s.id,
            name: s.name,
            durationMinutes: s.duration_minutes,
          })),
        };

  const items: NavItem[] = [
    { id: "day", label: "Today", href: dashHref("/dashboard/day", slug), icon: "today", match: ["day"] },
    { id: "checkin", label: "Check-in", href: dashHref("/dashboard/checkin", slug), icon: "scan", match: ["checkin"] },
    ...(owner
      ? [
          {
            id: "settings",
            label: "Settings",
            href: dashHref("/dashboard/settings", slug),
            icon: "settings" as const,
            match: ["settings", "closures", "staff", "payment"] as NavKey[],
            children: [
              { key: "settings" as const, label: "Venue", href: dashHref("/dashboard/settings", slug) },
              { key: "closures" as const, label: "Closures", href: dashHref("/dashboard/blackouts", slug) },
              { key: "staff" as const, label: "Staff", href: dashHref("/dashboard/staff", slug) },
              { key: "payment" as const, label: "Payment details", href: dashHref("/dashboard/payment-details", slug) },
            ],
          },
        ]
      : []),
  ];

  return (
    <ShellFrame
      title={title ?? TITLES[active]}
      backHref={active === "day" ? null : dashHref("/dashboard/day", slug)}
      homeHref={dashHref("/dashboard/day", slug)}
      venue={{ name: current.name, slug }}
      others={businesses
        .filter((b) => b.slug !== slug)
        .map((b) => ({ name: b.name, href: dashHref("/dashboard/day", b.slug) }))}
      newVenueHref={ctx.canCreateVenue ? "/dashboard/new" : null}
      email={ctx.email}
      active={active}
      items={items}
      publicHref={`/v/${slug}`}
      addBooking={addBooking}
    >
      {children}
    </ShellFrame>
  );
}
