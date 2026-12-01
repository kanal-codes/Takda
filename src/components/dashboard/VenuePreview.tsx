"use client";

import { useMemo, useState } from "react";
import Calendar from "@/components/venue/Calendar";
import { utcToLocalDate } from "@/lib/availability/tz";
import { dateKey } from "@/lib/calendar/format";
import { DEFAULT_TIMEZONE, validateVenueConfig, type VenueConfig } from "@/lib/venue/config";
import { previewSlots } from "@/lib/venue/preview";

/* What a customer would see this week, drawn from the unsaved draft. */
export default function VenuePreview({ config }: { config: VenueConfig }) {
  const [now] = useState(() => new Date());
  const [index, setIndex] = useState(0);

  const checked = useMemo(
    () => validateVenueConfig({ ...config, name: config.name || "Preview", slug: config.slug || "preview" }),
    [config]
  );

  if (!checked.ok) {
    return (
      <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
        Fix the problems in the form to see a preview.
      </p>
    );
  }

  const value = checked.value;
  const safeIndex = Math.min(index, value.resources.length - 1);
  const today = utcToLocalDate(now, DEFAULT_TIMEZONE);
  const slots = previewSlots(value, safeIndex, now);

  return (
    <div>
      {value.resources.length > 1 && (
        <div role="group" aria-label="Preview item" className="mb-3 flex flex-wrap gap-2">
          {value.resources.map((r, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === safeIndex}
              onClick={() => setIndex(i)}
              className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
                i === safeIndex ? "border-slate-900 bg-slate-900 text-white" : "border-slate-400 bg-white"
              }`}
            >
              {r.name}
            </button>
          ))}
        </div>
      )}
      <Calendar
        timezone={DEFAULT_TIMEZONE}
        slotMinutes={value.rules.slotMinutes}
        resourceName={value.resources[safeIndex].name}
        weekFrom={today}
        todayKey={dateKey(today)}
        view="week"
        dayIndex={0}
        onDayIndex={() => {}}
        slots={slots}
        loading={false}
        onRetry={() => {}}
        selection={null}
        mine={[]}
        onPick={() => {}}
        readOnly
      />
    </div>
  );
}
