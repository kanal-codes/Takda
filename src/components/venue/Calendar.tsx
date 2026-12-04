"use client";

import { useMemo } from "react";
import type { LocalDate } from "@/lib/availability/tz";
import {
  formatDayLabel,
  formatMinutes,
  formatMonthDay,
  formatTimeRange,
  formatWeekday,
} from "@/lib/calendar/format";
import { overlapsSelection, type Selection } from "@/lib/calendar/selection";
import { buildWeek, type ApiSlot, type CalSlot } from "@/lib/calendar/week";
import { CheckIcon, LockIcon, UserIcon } from "./icons";

const ROW_PX = 48;

type Visual = "available" | "selected" | "yours" | "reserved" | "turnover" | "blocked" | "unavailable" | "closed";

const LOOK: Record<Visual, { box: string; label: string; word: string }> = {
  available: {
    box: "border border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
    label: "",
    word: "available",
  },
  selected: {
    box: "bg-white text-slate-900 ring-[3px] ring-inset ring-slate-900",
    label: "Selected",
    word: "selected",
  },
  yours: {
    box: "border border-blue-700 bg-blue-100 text-blue-900",
    label: "Yours",
    word: "your booking",
  },
  reserved: {
    box: "border border-red-700 bg-red-100 text-red-900",
    label: "Taken",
    word: "reserved",
  },
  turnover: {
    box: "slot-turnover border border-red-300 text-red-900",
    label: "Turnover",
    word: "turnover time",
  },
  blocked: {
    box: "slot-blocked border border-slate-400 text-slate-800",
    label: "Blocked",
    word: "blocked",
  },
  unavailable: {
    box: "border border-slate-200 bg-slate-100 text-slate-600",
    label: "Unavailable",
    word: "unavailable",
  },
  closed: { box: "slot-closed text-slate-600", label: "Closed", word: "closed" },
};

function visualOf(slot: CalSlot, selection: Selection | null, mine: Selection[]): Visual {
  if (selection && slot.state === "available" && overlapsSelection(slot, selection)) {
    return "selected";
  }
  if (slot.state === "reserved" && mine.some((m) => overlapsSelection(slot, m))) return "yours";
  return slot.state;
}

interface Props {
  timezone: string;
  slotMinutes: number;
  resourceName: string;
  weekFrom: LocalDate;
  todayKey: string;
  view: "week" | "day";
  dayIndex: number;
  onDayIndex: (i: number) => void;
  slots?: ApiSlot[];
  loading: boolean;
  error?: string;
  onRetry: () => void;
  selection: Selection | null;
  mine: Selection[];
  onPick: (slot: CalSlot, all: CalSlot[]) => void;
  readOnly?: boolean;
}

export default function Calendar(props: Props) {
  const { timezone, slotMinutes, resourceName, weekFrom, todayKey, view, dayIndex } = props;

  const grid = useMemo(
    () => (props.slots ? buildWeek(props.slots, timezone, weekFrom, slotMinutes) : null),
    [props.slots, timezone, weekFrom, slotMinutes]
  );
  const all = useMemo(() => grid?.days.flatMap((d) => d.slots) ?? [], [grid]);

  if (props.error && !grid) {
    return (
      <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-900">
        <p>{props.error}</p>
        <button
          type="button"
          onClick={props.onRetry}
          className="mt-3 h-11 rounded-md bg-red-800 px-4 text-sm font-medium text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  if (props.loading || !grid) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading availability"
        className="h-96 animate-pulse rounded-lg bg-slate-100"
      />
    );
  }

  if (!grid.hasSlots) {
    return (
      <p className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-slate-700">
        No bookable hours this week. Try the next week.
      </p>
    );
  }

  const ppm = ROW_PX / slotMinutes;
  const height = (grid.gridEnd - grid.gridStart) * ppm;
  const shown = view === "day" ? [grid.days[dayIndex]] : grid.days;
  const cols = view === "day" ? "grid-cols-[3rem_minmax(0,1fr)]" : "grid-cols-[3rem_repeat(7,minmax(0,1fr))]";

  return (
    <div>
      {view === "day" && (
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Pick a day">
          {grid.days.map((d, i) => (
            <button
              key={d.key}
              type="button"
              onClick={() => props.onDayIndex(i)}
              aria-pressed={i === dayIndex}
              className={`flex h-14 min-w-14 flex-col items-center justify-center rounded-lg border px-2 text-sm ${
                i === dayIndex
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-900"
              }`}
            >
              <span className="font-medium">{formatWeekday(d.date)}</span>
              <span className="text-xs">{formatMonthDay(d.date)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <div className={`grid ${cols} gap-x-1 ${view === "week" ? "min-w-[640px]" : ""}`}>
          <div />
          {view === "week" &&
            shown.map((d) => (
              <div
                key={d.key}
                className={`pb-2 text-center text-sm ${
                  d.key === todayKey ? "font-semibold text-slate-900" : "text-slate-700"
                }`}
              >
                <div>{formatWeekday(d.date)}</div>
                <div className="text-xs">{formatMonthDay(d.date)}</div>
              </div>
            ))}
          {view === "day" && (
            <div className="pb-2 text-center text-sm font-medium text-slate-900">
              {formatDayLabel(shown[0].date)}
            </div>
          )}

          <div className="relative" style={{ height }} aria-hidden="true">
            {grid.ticks.map((m) => (
              <div
                key={m}
                className="absolute right-1 -translate-y-1/2 text-[11px] text-slate-600"
                style={{ top: (m - grid.gridStart) * ppm }}
              >
                {formatMinutes(m)}
              </div>
            ))}
          </div>

          {shown.map((d) => (
            <div
              key={d.key}
              role="group"
              aria-label={`${formatDayLabel(d.date)}, ${resourceName}`}
              className="relative"
              style={{ height }}
            >
              {d.closed.map((g) => {
                const h = (g.endMin - g.startMin) * ppm;
                return (
                  <div
                    key={g.startMin}
                    aria-hidden="true"
                    className="slot-closed absolute inset-x-0 flex items-center justify-center rounded-sm text-[11px] text-slate-600"
                    style={{ top: (g.startMin - grid.gridStart) * ppm, height: h - 2 }}
                  >
                    {h >= 28 ? "Closed" : ""}
                  </div>
                );
              })}
              {d.slots.map((s) => {
                const visual = visualOf(s, props.selection, props.mine);
                const look = LOOK[visual];
                const interactive = !props.readOnly && (visual === "available" || visual === "selected");
                const label = `${formatTimeRange(s.start, s.end, timezone)}, ${resourceName}, ${look.word}`;
                const style = {
                  top: (s.startMin - grid.gridStart) * ppm,
                  height: (s.endMin - s.startMin) * ppm - 2,
                };
                const text = visual === "available" ? formatMinutes(s.startMin) : look.label;
                const content = (
                  <span className="flex items-center justify-center gap-1 text-xs font-medium">
                    {visual === "reserved" && <LockIcon />}
                    {visual === "selected" && <CheckIcon />}
                    {visual === "yours" && <UserIcon />}
                    {text}
                  </span>
                );
                const cls = `absolute inset-x-0 flex items-center justify-center rounded-md ${look.box}`;
                return interactive ? (
                  <button
                    key={s.start.toISOString()}
                    type="button"
                    aria-pressed={visual === "selected"}
                    aria-label={label}
                    onClick={() => props.onPick(s, all)}
                    className={`${cls} cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700`}
                    style={style}
                  >
                    {content}
                  </button>
                ) : (
                  <div key={s.start.toISOString()} role="img" aria-label={label} className={cls} style={style}>
                    {content}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
