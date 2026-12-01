"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { addDays, utcToLocalDate } from "@/lib/availability/tz";
import {
  cityOf,
  dateKey,
  formatDayLabel,
  formatDuration,
  formatMonthDay,
  formatTimeRange,
  parseDateKey,
} from "@/lib/calendar/format";
import {
  minutesOf,
  planSelection,
  type DurationMode,
  type Selection,
} from "@/lib/calendar/selection";
import type { CalSlot } from "@/lib/calendar/week";
import BookingDialog, { type Target } from "./BookingDialog";
import Calendar from "./Calendar";
import { ChevronIcon } from "./icons";
import type { PublicResource, PublicServiceItem, PublicVenue } from "./types";
import { useAvailability } from "./useAvailability";

interface Props {
  venue: PublicVenue;
  resources: PublicResource[];
  services: PublicServiceItem[];
  todayKey: string;
}

interface Mine extends Selection {
  resourceId: string;
}

const REFRESH_MS = 60_000;

function subscribeNarrow(cb: () => void) {
  const mq = window.matchMedia("(max-width: 639px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

const LEGEND = [
  { label: "Available", cls: "border border-emerald-700 bg-emerald-50" },
  { label: "Taken", cls: "border border-red-700 bg-red-100" },
  { label: "Turnover", cls: "slot-turnover border border-red-300" },
  { label: "Blocked", cls: "slot-blocked border border-slate-400" },
  { label: "Closed", cls: "slot-closed" },
  { label: "Yours", cls: "border border-blue-700 bg-blue-100" },
];

function chip(active: boolean) {
  return `min-h-11 rounded-full border px-4 text-sm font-medium ${
    active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-400 bg-white text-slate-900"
  }`;
}

export default function BookingFlow({ venue, resources, services, todayKey }: Props) {
  const narrow = useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia("(max-width: 639px)").matches,
    () => false
  );
  const [viewChoice, setViewChoice] = useState<"week" | "day" | null>(null);
  const view = viewChoice ?? (narrow ? "day" : "week");

  const [resourceId, setResourceId] = useState(resources[0].id);
  const [serviceId, setServiceId] = useState<string | null>(services[0]?.id ?? null);
  const [weekKey, setWeekKey] = useState(todayKey);
  const [dayIndex, setDayIndex] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mine, setMine] = useState<Mine[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [dialogSel, setDialogSel] = useState<Selection | null>(null);

  const resource = resources.find((r) => r.id === resourceId) ?? resources[0];
  const service = services.find((s) => s.id === serviceId) ?? null;
  const weekFrom = parseDateKey(weekKey);
  const today = parseDateKey(todayKey);

  const { slots, loading, error } = useAvailability(resource.id, weekKey, refresh);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setRefresh((n) => n + 1);
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  const retry = useCallback(() => setRefresh((n) => n + 1), []);

  const lastDay = addDays(today, venue.maxAdvanceDays);
  const canGoBack = dateKey(weekFrom) > todayKey;
  const nextFrom = addDays(weekFrom, 7);
  const canGoForward = dateKey(nextFrom) <= dateKey(lastDay);

  function goWeek(delta: number) {
    const next = addDays(weekFrom, delta * 7);
    setWeekKey(dateKey(next < today ? today : next));
    setDayIndex(0);
    setNotice(null);
  }

  const mode: DurationMode = service
    ? { kind: "fixed", minutes: service.durationMinutes }
    : { kind: "flex", minMinutes: venue.minDurationMinutes, maxMinutes: venue.maxDurationMinutes };

  function pick(slot: CalSlot, all: CalSlot[]) {
    const result = planSelection({
      slots: all,
      clicked: slot,
      current: selection,
      slotMinutes: venue.slotMinutes,
      mode,
    });
    if (result.ok) {
      setSelection(result.selection);
      setNotice(null);
    } else {
      setNotice(result.message);
    }
  }

  function chooseResource(id: string) {
    setResourceId(id);
    setSelection(null);
    setNotice(null);
  }

  function chooseService(id: string | null) {
    setServiceId(id);
    setSelection(null);
    setNotice(null);
  }

  function onBooked(t: Target) {
    setMine((m) => [...m, { resourceId: t.resourceId, start: t.start, end: t.end }]);
    setSelection(null);
    setRefresh((n) => n + 1);
  }

  function onConflict() {
    setSelection(null);
    setRefresh((n) => n + 1);
  }

  const weekEnd = addDays(weekFrom, 6);
  const weekLabel = `${formatMonthDay(weekFrom)} to ${formatMonthDay(weekEnd)}`;
  const mineHere = mine.filter((m) => m.resourceId === resource.id);
  const selectionDay = selection
    ? formatDayLabel(utcToLocalDate(selection.start, venue.timezone))
    : "";

  return (
    <div className="pb-28">
      <section aria-labelledby="what" className="space-y-4">
        <h2 id="what" className="text-lg font-semibold">
          1. What are you booking?
        </h2>

        {resources.length > 1 && (
          <div role="group" aria-label="Choose one" className="flex flex-wrap gap-2">
            {resources.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={r.id === resource.id}
                onClick={() => chooseResource(r.id)}
                className={chip(r.id === resource.id)}
              >
                {r.name}
              </button>
            ))}
          </div>
        )}

        {services.length > 0 ? (
          <div role="group" aria-label="Service" className="flex flex-wrap gap-2">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === serviceId}
                onClick={() => chooseService(s.id)}
                className={chip(s.id === serviceId)}
              >
                {s.name} · {formatDuration(s.durationMinutes)}
                {s.pricePhp != null && ` · ₱${s.pricePhp.toLocaleString("en-PH")}`}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-700">
            Tap a start time, then tap a later time to book longer (up to{" "}
            {formatDuration(venue.maxDurationMinutes)}).
          </p>
        )}
      </section>

      <section aria-labelledby="when" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="when" className="text-lg font-semibold">
            2. Pick a time
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goWeek(-1)}
              disabled={!canGoBack}
              aria-label="Previous week"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-400 disabled:opacity-40"
            >
              <ChevronIcon dir="left" />
            </button>
            <span className="min-w-32 text-center text-sm font-medium">{weekLabel}</span>
            <button
              type="button"
              onClick={() => goWeek(1)}
              disabled={!canGoForward}
              aria-label="Next week"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-400 disabled:opacity-40"
            >
              <ChevronIcon dir="right" />
            </button>
            <button
              type="button"
              onClick={() => setViewChoice(view === "week" ? "day" : "week")}
              className="hidden h-11 rounded-lg border border-slate-400 px-3 text-sm font-medium sm:block"
            >
              {view === "week" ? "Day view" : "Week view"}
            </button>
          </div>
        </div>

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-700" aria-label="Legend">
          {LEGEND.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5">
              <span className={`inline-block h-4 w-4 rounded-sm ${l.cls}`} aria-hidden="true" />
              {l.label}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-600">
          Times are in {cityOf(venue.timezone)} time.
        </p>

        {notice && (
          <p role="status" className="mt-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
            {notice}
          </p>
        )}

        <div className="mt-4">
          <Calendar
            timezone={venue.timezone}
            slotMinutes={venue.slotMinutes}
            resourceName={resource.name}
            weekFrom={weekFrom}
            todayKey={todayKey}
            view={view}
            dayIndex={dayIndex}
            onDayIndex={setDayIndex}
            slots={slots}
            loading={loading}
            error={error}
            onRetry={retry}
            selection={selection}
            mine={mineHere}
            onPick={pick}
          />
        </div>
      </section>

      {selection && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-300 bg-white p-3 shadow-[0_-4px_12px_rgba(15,23,42,0.08)]">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <p className="flex-1 text-sm" aria-live="polite">
              <span className="block font-semibold">
                {selectionDay}, {formatTimeRange(selection.start, selection.end, venue.timezone)}
              </span>
              <span className="text-slate-700">
                {resource.name} · {formatDuration(minutesOf(selection))}
                {service?.pricePhp != null && ` · ₱${service.pricePhp.toLocaleString("en-PH")}`}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setDialogSel(selection)}
              className="h-12 rounded-lg bg-slate-900 px-6 text-base font-medium text-white"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {dialogSel && (
        <BookingDialog
          venue={venue}
          resource={resource}
          service={service}
          selection={dialogSel}
          onConflict={onConflict}
          onBooked={onBooked}
          onClose={() => setDialogSel(null)}
        />
      )}
    </div>
  );
}
