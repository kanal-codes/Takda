import { LockIcon } from "@/components/venue/icons";

type S = "free" | "taken" | "turnover" | "closed";

const HOURS = ["4 PM", "5 PM", "6 PM", "7 PM", "8 PM"];
const COURTS: { name: string; slots: S[] }[] = [
  { name: "Court 1", slots: ["free", "taken", "taken", "turnover", "free"] },
  { name: "Court 2", slots: ["free", "free", "taken", "taken", "turnover"] },
  { name: "Court 3", slots: ["taken", "free", "free", "free", "closed"] },
];

const LOOK: Record<S, string> = {
  free: "border border-emerald-700 bg-emerald-50 text-emerald-900",
  taken: "border border-red-700 bg-red-100 text-red-900",
  turnover: "slot-turnover border border-red-300 text-red-900",
  closed: "slot-closed text-slate-600",
};

/*
 * Static picture of the customer calendar for the landing page. Uses the same
 * colours, patterns and labels as the real one, so state never relies on
 * colour alone. The whole thing is one labelled image for screen readers.
 */
export default function CalendarMock() {
  return (
    <div
      role="img"
      aria-label="Example booking calendar for three courts from 4 to 9 PM. Free hours are green, taken hours are red with a lock, turnover time is striped and closed hours are grey."
      className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4"
    >
      <div aria-hidden="true" className="grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] gap-1.5 text-xs">
        <div />
        {COURTS.map((c) => (
          <div key={c.name} className="pb-1 text-center font-semibold text-ink">
            {c.name}
          </div>
        ))}
        {HOURS.map((h, row) => (
          <div key={h} className="contents">
            <div className="flex items-center text-text-muted">{h}</div>
            {COURTS.map((c) => {
              const s = c.slots[row];
              return (
                <div
                  key={c.name}
                  className={`flex h-11 items-center justify-center gap-1 rounded-md font-medium ${LOOK[s]}`}
                >
                  {s === "taken" && <LockIcon />}
                  {s === "free" ? h : s === "taken" ? "Taken" : s === "turnover" ? "Turnover" : "Closed"}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
