import Link from "next/link";
import { dashHref, type DashboardContext } from "@/lib/dashboard/context";
import SignOutButton from "./SignOutButton";

export type NavKey = "day" | "settings" | "closures" | "staff";

export default function Shell({
  ctx,
  active,
  children,
}: {
  ctx: DashboardContext & { current: NonNullable<DashboardContext["current"]> };
  active: NavKey;
  children: React.ReactNode;
}) {
  const { current, businesses } = ctx;
  const owner = current.role === "owner";
  const items: { key: NavKey; label: string; path: string }[] = [
    { key: "day", label: "Day", path: "/dashboard/day" },
    ...(owner
      ? [
          { key: "settings" as const, label: "Settings", path: "/dashboard/settings" },
          { key: "closures" as const, label: "Closures", path: "/dashboard/blackouts" },
          { key: "staff" as const, label: "Staff", path: "/dashboard/staff" },
        ]
      : []),
  ];
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-4 sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs text-slate-600">Takda dashboard</p>
          <h1 className="text-xl font-semibold">{current.name}</h1>
          {businesses.length > 1 && (
            <p className="mt-1 text-sm text-slate-700">
              Switch:{" "}
              {businesses
                .filter((b) => b.slug !== current.slug)
                .map((b, i) => (
                  <span key={b.id}>
                    {i > 0 && ", "}
                    <Link className="underline" href={dashHref("/dashboard/day", b.slug)}>
                      {b.name}
                    </Link>
                  </span>
                ))}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-700 sm:inline">{ctx.email}</span>
          <SignOutButton />
        </div>
      </header>
      <nav aria-label="Dashboard" className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium">
        {items.map((i) => (
          <Link
            key={i.key}
            href={dashHref(i.path, current.slug)}
            aria-current={i.key === active ? "page" : undefined}
            className={i.key === active ? "border-b-2 border-slate-900 pb-1" : "pb-1 text-slate-700 underline"}
          >
            {i.label}
          </Link>
        ))}
        <Link className="pb-1 text-slate-700 underline" href={`/v/${current.slug}`} target="_blank">
          Public page
        </Link>
        <Link className="pb-1 text-slate-700 underline" href="/dashboard/new">
          New venue
        </Link>
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}
