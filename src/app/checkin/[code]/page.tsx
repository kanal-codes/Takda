import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import CheckInButton from "@/components/dashboard/CheckInButton";
import PublicHeader from "@/components/site/PublicHeader";
import { utcToLocalDate } from "@/lib/availability/tz";
import { getCustomerName, loadCheckInView } from "@/lib/booking/checkIn";
import { normalizeCode } from "@/lib/booking/checkInCode";
import { getClientIp, rateLimit } from "@/lib/booking/rateLimit";
import { isStaffOf } from "@/lib/booking/session";
import { checkInCheck } from "@/lib/booking/stateMachine";
import { formatClock, formatDayLabel, formatTimeRange } from "@/lib/calendar/format";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Check-in", robots: { index: false }, referrer: "no-referrer" };

const STATUS: Record<string, string> = {
  pending: "Waiting for approval",
  confirmed: "Booked",
  checked_in: "Checked in",
  completed: "Finished",
  cancelled: "Cancelled",
  declined: "Declined",
  no_show: "No-show",
};

/*
 * What a QR code opens. Anyone sees venue, resource, time and status and
 * nothing else (PRD QR-2). A signed-in member of the venue also sees the
 * customer's name and the Check in button (QR-3).
 */
export default async function CheckInPage({ params }: PageProps<"/checkin/[code]">) {
  await connection();
  const { code: raw } = await params;
  const code = normalizeCode(raw);
  if (!code) notFound();

  const admin = createAdminClient();
  const limited = await rateLimit(admin, "public:ip", getClientIp(new Request("http://localhost", { headers: await headers() })), 60, 60);
  if (!limited.allowed) {
    return (
      <>
        <PublicHeader />
        <main id="main" className="mx-auto w-full max-w-md px-4 py-10 text-center">
          <h1 className="text-2xl font-semibold">Too many requests</h1>
          <p className="mt-2 text-text-body">Wait a minute and scan again.</p>
        </main>
      </>
    );
  }

  const view = await loadCheckInView(admin, code);
  if (!view) notFound();

  const { staff } = await isStaffOf(admin, view.businessId);
  const customerName = staff ? await getCustomerName(admin, code) : null;
  const check = checkInCheck(view.status, view.start, view.end, new Date());
  const day = formatDayLabel(utcToLocalDate(view.start, view.timezone));

  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto w-full max-w-md flex-1 px-4 py-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <p className="text-sm text-text-muted">{view.businessName}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{view.resourceName}</h1>
          <p className="mt-1 text-lg">
            {day}, {formatTimeRange(view.start, view.end, view.timezone)}
          </p>
          <p className="mt-3">
            <span className="inline-block rounded-full border border-input px-3 py-0.5 text-sm font-medium">
              {STATUS[view.status] ?? view.status}
            </span>
          </p>
          <p className="mt-3 font-mono text-sm text-text-muted">Code {code}</p>

          {staff && (
            <div className="mt-6 border-t border-slate-200 pt-5">
              {customerName && (
                <p className="mb-4 text-lg">
                  <span className="text-text-muted">Customer: </span>
                  <span className="font-semibold">{customerName}</span>
                </p>
              )}
              {check.ok ? (
                <CheckInButton code={code} />
              ) : (
                <div role="status" className="rounded-2xl border-2 border-amber-700 bg-amber-50 p-4 text-amber-950">
                  <p className="flex items-center gap-2 font-semibold">
                    <span aria-hidden="true">!</span>
                    Can&apos;t check in
                  </p>
                  <p className="mt-1">{check.message}</p>
                  {check.opensAt && (
                    <p className="mt-1 font-medium">Check-in opens at {formatClock(check.opensAt, view.timezone)}.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {!staff && (
            <p className="mt-6 border-t border-slate-200 pt-4 text-sm text-text-body">
              Venue staff:{" "}
              <Link href={`/login?next=${encodeURIComponent(`/checkin/${code}`)}`} className="font-medium underline">
                sign in
              </Link>{" "}
              to check this booking in.
            </p>
          )}
        </div>
      </main>
    </>
  );
}
