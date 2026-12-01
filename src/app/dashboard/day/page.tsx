import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import PrintNow from "@/components/dashboard/PrintNow";
import QuickAdd from "@/components/dashboard/QuickAdd";
import RowActions from "@/components/dashboard/RowActions";
import Shell from "@/components/dashboard/Shell";
import { addDays, utcToLocalDate, zonedTimeToUtc } from "@/lib/availability/tz";
import { parseRange } from "@/lib/booking/range";
import { dateKey, formatMonthDay, formatTimeRange, formatWeekday, parseDateKey } from "@/lib/calendar/format";
import { dashHref, loadDashboard } from "@/lib/dashboard/context";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Day view", robots: { index: false } };

interface Row {
  id: string;
  code: string;
  resource_id: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  during: string;
  status: string;
  source: string;
  notes: string | null;
}

const STATUS_TEXT: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  completed: "Completed",
  cancelled: "Cancelled",
  declined: "Declined",
  no_show: "No-show",
};
const RELEASED = ["cancelled", "declined", "no_show"];

const first = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

function validDate(key: string | undefined): string | null {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const d = parseDateKey(key);
  const check = new Date(Date.UTC(d.year, d.month - 1, d.day));
  return check.getUTCFullYear() === d.year && check.getUTCMonth() === d.month - 1 && check.getUTCDate() === d.day
    ? key
    : null;
}

export default async function DayPage({ searchParams }: PageProps<"/dashboard/day">) {
  await connection();
  const sp = await searchParams;
  const ctx = await loadDashboard(first(sp.b));

  if (!ctx.current) {
    return (
      <main className="mx-auto w-full max-w-lg px-4 py-16">
        <h1 className="text-2xl font-semibold">No venue linked to this account</h1>
        <p className="mt-2 text-slate-700">
          Ask the venue owner to add {ctx.email} as staff, or set up your own venue.
        </p>
        <Link href="/dashboard/new" className="mt-5 inline-flex h-12 items-center rounded-lg bg-slate-900 px-5 font-medium text-white">
          Create a venue
        </Link>
      </main>
    );
  }

  const business = ctx.current;
  const tz = business.timezone;
  const todayKey = dateKey(utcToLocalDate(new Date(), tz));
  const key = validDate(first(sp.date)) ?? todayKey;
  const date = parseDateKey(key);
  const from = zonedTimeToUtc(date, 0, tz);
  const to = zonedTimeToUtc(addDays(date, 1), 0, tz);
  const printMode = first(sp.print) === "1";

  const supabase = await createClient();
  const [bookingsRes, resourcesRes, servicesRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id,code,resource_id,customer_name,customer_email,customer_phone,during,status,source,notes")
      .eq("business_id", business.id)
      .overlaps("during", `[${from.toISOString()},${to.toISOString()})`),
    supabase.from("resources").select("id,name,active").eq("business_id", business.id).order("name"),
    supabase
      .from("services")
      .select("id,name,duration_minutes")
      .eq("business_id", business.id)
      .eq("active", true)
      .order("duration_minutes"),
  ]);

  const resources = (resourcesRes.data ?? []) as { id: string; name: string; active: boolean }[];
  const names = new Map(resources.map((r) => [r.id, r.name]));
  const rows = ((bookingsRes.data ?? []) as Row[])
    .map((b) => ({ ...b, range: parseRange(b.during) }))
    .sort((a, b) => a.range.start.getTime() - b.range.start.getTime());
  const active = rows.filter((r) => !RELEASED.includes(r.status));
  const released = rows.filter((r) => RELEASED.includes(r.status));

  const longDate = `${formatWeekday(date, "long")}, ${formatMonthDay(date)}, ${date.year}`;
  const href = (k: string, extra: Record<string, string> = {}) =>
    dashHref("/dashboard/day", business.slug, { date: k, ...extra });

  if (printMode) {
    const sheet = rows.filter((r) => r.status !== "cancelled" && r.status !== "declined");
    return (
      <main className="mx-auto w-full max-w-4xl p-4 print:max-w-none print:p-0">
        <PrintNow backHref={href(key)} />
        <h1 className="text-xl font-semibold print:text-lg">
          {business.name}: day sheet
        </h1>
        <p className="text-sm text-slate-700">{longDate}</p>
        <table className="mt-3 w-full border-collapse text-sm print:text-xs">
          <thead>
            <tr className="border-b-2 border-slate-900 text-left">
              <th className="py-1 pr-3">Time</th>
              <th className="py-1 pr-3">Resource</th>
              <th className="py-1 pr-3">Customer</th>
              <th className="py-1 pr-3">Phone</th>
              <th className="py-1">Status</th>
            </tr>
          </thead>
          <tbody>
            {sheet.map((r) => (
              <tr key={r.id} className="border-b border-slate-300 align-top">
                <td className="py-1 pr-3 whitespace-nowrap">{formatTimeRange(r.range.start, r.range.end, tz)}</td>
                <td className="py-1 pr-3">{names.get(r.resource_id) ?? "Resource"}</td>
                <td className="py-1 pr-3">{r.customer_name}</td>
                <td className="py-1 pr-3 whitespace-nowrap">{r.customer_phone ?? ""}</td>
                <td className="py-1">{STATUS_TEXT[r.status] ?? r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sheet.length === 0 && <p className="mt-3 text-sm">No bookings on this day.</p>}
      </main>
    );
  }

  const quickAdd = resources.filter((r) => r.active).map((r) => ({ id: r.id, name: r.name }));

  return (
    <Shell ctx={{ ...ctx, current: business }} active="day">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{longDate}</h2>
          <p className="text-sm text-slate-700">
            {active.length} booking{active.length === 1 ? "" : "s"}
            {key === todayKey ? " today" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {quickAdd.length > 0 && (
            <QuickAdd
              slug={business.slug}
              timezone={tz}
              slotMinutes={business.slot_minutes}
              minDurationMinutes={business.min_duration_minutes}
              maxDurationMinutes={business.max_duration_minutes}
              dateKey={key}
              resources={quickAdd}
              services={((servicesRes.data ?? []) as { id: string; name: string; duration_minutes: number }[]).map((s) => ({
                id: s.id,
                name: s.name,
                durationMinutes: s.duration_minutes,
              }))}
            />
          )}
          <Link href={href(key, { print: "1" })} className="flex h-11 items-center rounded-lg border border-slate-400 px-4 text-sm font-medium">
            Print day sheet
          </Link>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={href(dateKey(addDays(date, -1)))} className="flex h-11 items-center rounded-lg border border-slate-400 px-3 font-medium">
          Previous day
        </Link>
        <Link href={href(todayKey)} className="flex h-11 items-center rounded-lg border border-slate-400 px-3 font-medium">
          Today
        </Link>
        <Link href={href(dateKey(addDays(date, 1)))} className="flex h-11 items-center rounded-lg border border-slate-400 px-3 font-medium">
          Next day
        </Link>
        <form method="get" className="flex items-center gap-2">
          <input type="hidden" name="b" value={business.slug} />
          <label htmlFor="day-pick" className="sr-only">
            Go to date
          </label>
          <input id="day-pick" type="date" name="date" defaultValue={key} className="h-11 rounded-lg border border-slate-400 px-2" />
          <button type="submit" className="h-11 rounded-lg border border-slate-400 px-3 font-medium">
            Go
          </button>
        </form>
      </div>

      {bookingsRes.error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          Couldn&apos;t load bookings: {bookingsRes.error.message}
        </p>
      )}

      <ul className="mt-5 space-y-3">
        {active.map((r) => (
          <li key={r.id} className="rounded-lg border border-slate-300 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-base font-semibold">{formatTimeRange(r.range.start, r.range.end, tz)}</p>
                <p className="text-sm text-slate-700">{names.get(r.resource_id) ?? "Resource"}</p>
              </div>
              <span className="rounded-full border border-slate-400 px-3 py-0.5 text-xs font-medium">
                {STATUS_TEXT[r.status] ?? r.status}
              </span>
            </div>
            <p className="mt-2 font-medium">{r.customer_name}</p>
            <p className="text-sm text-slate-700">
              {r.customer_phone && (
                <a className="underline" href={`tel:${r.customer_phone}`}>
                  {r.customer_phone}
                </a>
              )}
              {r.customer_phone && r.customer_email && " · "}
              {r.customer_email}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {r.source === "staff" ? "Added by staff" : "Booked online"} · code {r.code}
            </p>
            {r.notes && <p className="mt-1 text-sm">Note: {r.notes}</p>}
            <div className="mt-3">
              <RowActions code={r.code} status={r.status} />
            </div>
          </li>
        ))}
      </ul>
      {active.length === 0 && <p className="mt-5 rounded-lg bg-slate-50 p-6 text-center text-slate-700">No bookings on this day.</p>}

      {released.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm font-medium">Cancelled and released ({released.length})</summary>
          <ul className="mt-3 space-y-2">
            {released.map((r) => (
              <li key={r.id} className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                {formatTimeRange(r.range.start, r.range.end, tz)}, {names.get(r.resource_id) ?? "Resource"}, {r.customer_name}{" "}
                ({STATUS_TEXT[r.status] ?? r.status})
              </li>
            ))}
          </ul>
        </details>
      )}
    </Shell>
  );
}
