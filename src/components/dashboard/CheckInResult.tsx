import { utcToLocalDate } from "@/lib/availability/tz";
import { formatClock, formatDayLabel, formatTimeRange } from "@/lib/calendar/format";

export interface CheckInSummary {
  code: string;
  businessName: string;
  resourceName: string;
  timezone: string;
  start: string;
  end: string;
  status: string;
  customerName: string | null;
}

export type CheckInOutcome =
  | { kind: "ok"; booking: CheckInSummary }
  | { kind: "refused"; message: string; reason?: string; opensAt?: string; booking?: CheckInSummary }
  | { kind: "error"; message: string };

/* Turns an /api/checkin response into something the screen can show. */
export async function readCheckInResponse(res: Response): Promise<CheckInOutcome> {
  const json = await res.json().catch(() => null);
  if (res.ok) return { kind: "ok", booking: json.booking as CheckInSummary };
  if (res.status === 409) {
    return { kind: "refused", message: json?.message ?? "Can't check in.", reason: json?.reason, opensAt: json?.opensAt, booking: json?.booking };
  }
  return { kind: "error", message: json?.message ?? "Something went wrong. Please try again." };
}

function when(b: CheckInSummary) {
  const start = new Date(b.start);
  return `${formatDayLabel(utcToLocalDate(start, b.timezone))}, ${formatTimeRange(start, new Date(b.end), b.timezone)}`;
}

/*
 * Shows the outcome with an icon and a word as well as colour, so a warning
 * is never colour alone. `headingRef` lets the scanner move focus here.
 */
export default function CheckInResultCard({
  outcome,
  headingRef,
}: {
  outcome: CheckInOutcome;
  headingRef?: React.Ref<HTMLHeadingElement>;
}) {
  const ok = outcome.kind === "ok";
  const booking = outcome.kind === "error" ? undefined : outcome.booking;
  const opens =
    outcome.kind === "refused" && outcome.opensAt && booking
      ? `Check-in opens at ${formatClock(new Date(outcome.opensAt), booking.timezone)}.`
      : null;

  return (
    <div
      role="status"
      className={`rounded-2xl border-2 p-5 ${ok ? "border-emerald-700 bg-emerald-50 text-emerald-950" : "border-amber-700 bg-amber-50 text-amber-950"}`}
    >
      <h2 ref={headingRef} tabIndex={-1} className="flex items-center gap-2 text-xl font-semibold outline-none">
        <span aria-hidden="true">{ok ? "\u2713" : "!"}</span>
        {ok ? "Checked in" : outcome.kind === "error" ? "Something went wrong" : "Can't check in"}
      </h2>
      {outcome.kind !== "ok" && <p className="mt-1">{outcome.message}</p>}
      {opens && <p className="mt-1 font-medium">{opens}</p>}
      {booking && (
        <dl className="mt-3 space-y-1 text-sm">
          {booking.customerName && (
            <div>
              <dt className="inline text-text-muted">Customer: </dt>
              <dd className="inline font-semibold">{booking.customerName}</dd>
            </div>
          )}
          <div>
            <dt className="inline text-text-muted">Booking: </dt>
            <dd className="inline font-semibold">
              {booking.resourceName}, {when(booking)}
            </dd>
          </div>
          <div>
            <dt className="inline text-text-muted">Code: </dt>
            <dd className="inline font-mono font-semibold">{booking.code}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
