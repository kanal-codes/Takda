"use client";

import { DAY_NAMES, DAY_ORDER, cloneWeek, isOvernight, type HourWindow, type WeekHours } from "@/lib/venue/config";

interface Props {
  value: WeekHours;
  onChange: (next: WeekHours) => void;
  idPrefix: string;
}

const timeInput =
  "h-11 rounded-lg border border-slate-400 bg-white px-2 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";

export default function HoursEditor({ value, onChange, idPrefix }: Props) {
  function edit(day: number, fn: (windows: HourWindow[]) => HourWindow[]) {
    const next = cloneWeek(value);
    next[day] = fn(next[day]);
    onChange(next);
  }

  function copyMondayToAll() {
    const monday = value[1].map((w) => ({ ...w }));
    onChange(value.map(() => monday.map((w) => ({ ...w }))));
  }

  return (
    <div>
      <ul className="space-y-3">
        {DAY_ORDER.map((d) => (
          <li key={d} className="rounded-lg border border-slate-300 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{DAY_NAMES[d]}</span>
              <button
                type="button"
                onClick={() => edit(d, (w) => [...w, { open: "09:00", close: "17:00" }])}
                className="h-10 rounded-lg border border-slate-400 px-3 text-sm font-medium"
              >
                {value[d].length === 0 ? "Add hours" : "Add another window"}
              </button>
            </div>
            {value[d].length === 0 && <p className="mt-1 text-sm text-slate-600">Closed</p>}
            {value[d].map((w, i) => (
              <div key={i} className="mt-2 flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`${idPrefix}-${d}-${i}-open`}>
                  {DAY_NAMES[d]} opens
                </label>
                <input
                  id={`${idPrefix}-${d}-${i}-open`}
                  type="time"
                  className={timeInput}
                  value={w.open}
                  onChange={(e) => edit(d, (ws) => ws.map((x, j) => (j === i ? { ...x, open: e.target.value } : x)))}
                />
                <span aria-hidden="true">to</span>
                <label className="sr-only" htmlFor={`${idPrefix}-${d}-${i}-close`}>
                  {DAY_NAMES[d]} closes
                </label>
                <input
                  id={`${idPrefix}-${d}-${i}-close`}
                  type="time"
                  className={timeInput}
                  value={w.close}
                  onChange={(e) => edit(d, (ws) => ws.map((x, j) => (j === i ? { ...x, close: e.target.value } : x)))}
                />
                {w.open && w.close && isOvernight(w) && (
                  <span className="text-sm text-slate-700">closes the next day</span>
                )}
                <button
                  type="button"
                  onClick={() => edit(d, (ws) => ws.filter((_, j) => j !== i))}
                  aria-label={`Remove ${DAY_NAMES[d]} window ${i + 1}`}
                  className="h-10 rounded-lg border border-slate-400 px-3 text-sm"
                >
                  Remove
                </button>
              </div>
            ))}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={copyMondayToAll}
        className="mt-3 h-10 rounded-lg border border-slate-400 px-3 text-sm font-medium"
      >
        Copy Monday to every day
      </button>
    </div>
  );
}
