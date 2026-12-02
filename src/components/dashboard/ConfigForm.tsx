"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  cloneWeek,
  slugify,
  validateVenueConfig,
  type ConfigError,
  type VenueConfig,
  type VenueRules,
} from "@/lib/venue/config";
import { TEMPLATES, draftFromTemplate } from "@/lib/venue/templates";
import HoursEditor from "./HoursEditor";
import VenuePreview from "./VenuePreview";

interface Props {
  mode: "create" | "edit";
  initial: VenueConfig;
}

const field =
  "h-12 w-full rounded-lg border border-input bg-white px-3 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";
const small = "h-11 rounded-lg border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";

function NumField(props: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <label htmlFor={props.id} className="mb-1 block text-sm font-medium">
        {props.label}
      </label>
      <input
        id={props.id}
        type="number"
        inputMode="numeric"
        className={field}
        value={Number.isFinite(props.value) ? props.value : ""}
        onChange={(e) => props.onChange(e.target.value === "" ? NaN : Number(e.target.value))}
      />
      {props.hint && <p className="mt-1 text-xs text-slate-600">{props.hint}</p>}
    </div>
  );
}

export default function ConfigForm({ mode, initial }: Props) {
  const router = useRouter();
  const errorRef = useRef<HTMLDivElement>(null);
  const [cfg, setCfg] = useState<VenueConfig>(initial);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<ConfigError[]>([]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  function patch(p: Partial<VenueConfig>) {
    setCfg((c) => ({ ...c, ...p }));
    setSaved(false);
  }
  function patchRules(p: Partial<VenueRules>) {
    setCfg((c) => ({ ...c, rules: { ...c.rules, ...p } }));
    setSaved(false);
  }

  function chooseTemplate(id: string) {
    setTemplateId(id);
    setCfg((c) => draftFromTemplate(id, c));
  }

  function setName(name: string) {
    setCfg((c) => ({ ...c, name, slug: mode === "create" && !slugTouched ? slugify(name) : c.slug }));
  }

  function showErrors(list: ConfigError[]) {
    setErrors(list);
    setTimeout(() => errorRef.current?.focus(), 0);
  }

  async function save() {
    setSaved(false);
    const check = validateVenueConfig(cfg);
    if (!check.ok) return showErrors(check.errors);
    setErrors([]);
    setBusy(true);
    try {
      const res = await fetch(mode === "create" ? "/api/dashboard/venues" : `/api/dashboard/venues/${cfg.slug}`, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(check.value),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        showErrors(json?.errors ?? [{ path: json?.field ?? "", message: json?.message ?? "Something went wrong. Please try again." }]);
        setBusy(false);
        return;
      }
      if (mode === "create") {
        router.replace(`/dashboard/day?b=${encodeURIComponent(json.slug)}`);
        router.refresh();
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      showErrors([{ path: "", message: "Couldn't reach the server. Check your connection." }]);
    }
    setBusy(false);
  }

  const section = "mt-10 border-t border-slate-200 pt-6";
  const h2 = "text-lg font-semibold";

  return (
    <div>
      {errors.length > 0 && (
        <div
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="mb-6 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950"
        >
          <p className="font-medium">Please fix {errors.length === 1 ? "this" : "these"} first:</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.slice(0, 8).map((e, i) => (
              <li key={i}>{e.message}</li>
            ))}
          </ul>
        </div>
      )}

      {mode === "create" && (
        <section aria-labelledby="tpl">
          <h2 id="tpl" className={h2}>
            1. Start from a template
          </h2>
          <p className="mt-1 text-sm text-slate-700">
            It fills in typical items, services, hours and rules. You can change everything. Picking another
            template replaces the items below.
          </p>
          <div role="group" aria-label="Template" className="mt-3 grid gap-3 sm:grid-cols-2">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={templateId === t.id}
                onClick={() => chooseTemplate(t.id)}
                className={`rounded-lg border p-4 text-left ${
                  templateId === t.id ? "border-slate-900 ring-2 ring-slate-900" : "border-slate-300"
                }`}
              >
                <span className="block font-medium">{t.label}</span>
                <span className="mt-1 block text-sm text-slate-700">{t.blurb}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="about" className={mode === "create" ? section : ""}>
        <h2 id="about" className={h2}>
          {mode === "create" ? "2. About your venue" : "About your venue"}
        </h2>
        <div className="mt-3 space-y-4">
          <div>
            <label htmlFor="cf-name" className="mb-1 block text-sm font-medium">Venue name</label>
            <input id="cf-name" className={field} value={cfg.name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
          <div>
            <label htmlFor="cf-slug" className="mb-1 block text-sm font-medium">Web address</label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-600">/v/</span>
              <input
                id="cf-slug"
                className={field}
                value={cfg.slug}
                readOnly={mode === "edit"}
                onChange={(e) => {
                  setSlugTouched(true);
                  patch({ slug: e.target.value.toLowerCase() });
                }}
                maxLength={40}
              />
            </div>
            {mode === "edit" && <p className="mt-1 text-xs text-slate-600">The address can&apos;t change after setup, so shared links keep working.</p>}
          </div>
          <div>
            <label htmlFor="cf-address" className="mb-1 block text-sm font-medium">Address</label>
            <input id="cf-address" className={field} value={cfg.address} onChange={(e) => patch({ address: e.target.value })} maxLength={200} />
          </div>
          <div>
            <label htmlFor="cf-desc" className="mb-1 block text-sm font-medium">Short description</label>
            <textarea id="cf-desc" rows={3} className={`${field} h-auto py-2`} value={cfg.description} onChange={(e) => patch({ description: e.target.value })} maxLength={500} />
          </div>
        </div>
      </section>

      <section aria-labelledby="items" className={section}>
        <h2 id="items" className={h2}>{mode === "create" ? "3. What customers book" : "What customers book"}</h2>
        <p className="mt-1 text-sm text-slate-700">Courts, chairs, stylists, rooms. Each one has its own calendar.</p>
        <ul className="mt-3 space-y-4">
          {cfg.resources.map((r, i) => (
            <li key={i} className="rounded-lg border border-slate-300 p-3">
              <div className="flex gap-2">
                <label htmlFor={`cf-res-${i}`} className="sr-only">Item {i + 1} name</label>
                <input
                  id={`cf-res-${i}`}
                  className={field}
                  value={r.name}
                  maxLength={60}
                  onChange={(e) => patch({ resources: cfg.resources.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                />
                <button
                  type="button"
                  disabled={cfg.resources.length === 1}
                  onClick={() => patch({ resources: cfg.resources.filter((_, j) => j !== i) })}
                  className="h-12 rounded-lg border border-input px-3 text-sm font-medium disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={r.hours !== null}
                  onChange={(e) =>
                    patch({
                      resources: cfg.resources.map((x, j) =>
                        j === i ? { ...x, hours: e.target.checked ? cloneWeek(cfg.hours) : null } : x
                      ),
                    })
                  }
                />
                Different opening hours for this one
              </label>
              {r.hours && (
                <div className="mt-3">
                  <HoursEditor
                    idPrefix={`cf-rh-${i}`}
                    value={r.hours}
                    onChange={(w) => patch({ resources: cfg.resources.map((x, j) => (j === i ? { ...x, hours: w } : x)) })}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
        {cfg.resources.length < 20 && (
          <button
            type="button"
            onClick={() => patch({ resources: [...cfg.resources, { name: `Item ${cfg.resources.length + 1}`, hours: null }] })}
            className="mt-3 h-11 rounded-lg border border-input px-4 text-sm font-medium"
          >
            Add another
          </button>
        )}
        {mode === "edit" && (
          <p className="mt-2 text-xs text-slate-600">Removed items stop appearing for customers. Their past bookings are kept.</p>
        )}
      </section>

      <section aria-labelledby="svc" className={section}>
        <h2 id="svc" className={h2}>{mode === "create" ? "4. Services (optional)" : "Services (optional)"}</h2>
        <p className="mt-1 text-sm text-slate-700">
          With no services, customers choose how long to book. With services, they pick one and the length is fixed.
        </p>
        <ul className="mt-3 space-y-3">
          {cfg.services.map((s, i) => (
            <li key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border border-slate-300 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor={`cf-sn-${i}`} className="mb-1 block text-xs text-slate-600">Name</label>
                <input id={`cf-sn-${i}`} className={small + " w-full"} value={s.name} maxLength={60}
                  onChange={(e) => patch({ services: cfg.services.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              </div>
              <div>
                <label htmlFor={`cf-sd-${i}`} className="mb-1 block text-xs text-slate-600">Minutes</label>
                <input id={`cf-sd-${i}`} type="number" inputMode="numeric" className={small + " w-full"}
                  value={Number.isFinite(s.durationMinutes) ? s.durationMinutes : ""}
                  onChange={(e) => patch({ services: cfg.services.map((x, j) => (j === i ? { ...x, durationMinutes: e.target.value === "" ? NaN : Number(e.target.value) } : x)) })} />
              </div>
              <div>
                <label htmlFor={`cf-sp-${i}`} className="mb-1 block text-xs text-slate-600">Price in PHP</label>
                <input id={`cf-sp-${i}`} type="number" inputMode="decimal" className={small + " w-full"}
                  value={s.pricePhp ?? ""}
                  onChange={(e) => patch({ services: cfg.services.map((x, j) => (j === i ? { ...x, pricePhp: e.target.value === "" ? null : Number(e.target.value) } : x)) })} />
              </div>
              <div className="flex items-end">
                <button type="button" onClick={() => patch({ services: cfg.services.filter((_, j) => j !== i) })}
                  className="h-11 rounded-lg border border-input px-3 text-sm font-medium">
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
        {cfg.services.length < 20 && (
          <button type="button"
            onClick={() => patch({ services: [...cfg.services, { name: "", durationMinutes: cfg.rules.slotMinutes, pricePhp: null }] })}
            className="mt-3 h-11 rounded-lg border border-input px-4 text-sm font-medium">
            Add a service
          </button>
        )}
      </section>

      <section aria-labelledby="hrs" className={section}>
        <h2 id="hrs" className={h2}>{mode === "create" ? "5. Opening hours" : "Opening hours"}</h2>
        <p className="mt-1 text-sm text-slate-700">
          Add a window per day. For hours past midnight, set the closing time earlier than the opening time
          (for example 8 PM to 2 AM). Times are Philippine time.
        </p>
        <div className="mt-3">
          <HoursEditor idPrefix="cf-h" value={cfg.hours} onChange={(w) => patch({ hours: w })} />
        </div>
      </section>

      <section aria-labelledby="rules" className={section}>
        <h2 id="rules" className={h2}>{mode === "create" ? "6. Booking rules" : "Booking rules"}</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <NumField id="r-slot" label="Slot length (minutes)" hint="The smallest bookable step." value={cfg.rules.slotMinutes} onChange={(n) => patchRules({ slotMinutes: n })} />
          <NumField id="r-min" label="Shortest booking (minutes)" value={cfg.rules.minDurationMinutes} onChange={(n) => patchRules({ minDurationMinutes: n })} />
          <NumField id="r-max" label="Longest booking (minutes)" value={cfg.rules.maxDurationMinutes} onChange={(n) => patchRules({ maxDurationMinutes: n })} />
          <NumField id="r-lead" label="Notice needed (minutes)" hint="How far ahead a customer must book. Staff can skip this." value={cfg.rules.leadMinutes} onChange={(n) => patchRules({ leadMinutes: n })} />
          <NumField id="r-adv" label="Book up to (days ahead)" value={cfg.rules.maxAdvanceDays} onChange={(n) => patchRules({ maxAdvanceDays: n })} />
          <NumField id="r-cut" label="Cancellation cutoff (hours)" hint="Customers can cancel until this long before the start." value={cfg.rules.cancelCutoffHours} onChange={(n) => patchRules({ cancelCutoffHours: n })} />
          <NumField id="r-buf" label="Turnover time (minutes)" hint="A gap after each booking, for cleaning or resetting." value={cfg.rules.bufferMinutes} onChange={(n) => patchRules({ bufferMinutes: n })} />
          <NumField id="r-act" label="Active bookings per email" hint="Stops one person holding many slots." value={cfg.rules.maxActivePerEmail} onChange={(n) => patchRules({ maxActivePerEmail: n })} />
          <NumField id="r-rem" label="Reminder email (minutes before)" hint="Sent to customers who gave an email. 0 turns reminders off." value={cfg.rules.reminderMinutes} onChange={(n) => patchRules({ reminderMinutes: n })} />
        </div>
        <div className="mt-5 rounded-lg border border-slate-200 bg-white p-4">
          <label className="flex min-h-11 items-start gap-3">
            <input
              id="r-appr"
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0 accent-slate-900"
              checked={cfg.rules.requireApproval}
              onChange={(e) => patchRules({ requireApproval: e.target.checked })}
            />
            <span>
              <span className="block text-sm font-medium">Approve online bookings myself</span>
              <span className="block text-xs text-slate-600">
                Online bookings wait as requests until you or your staff approve or decline them. Bookings staff add
                themselves are confirmed right away. Turn this off for instant booking.
              </span>
            </span>
          </label>
          {cfg.rules.requireApproval && (
            <div className="mt-4 max-w-xs">
              <NumField id="r-hold" label="Hours to answer a request" hint="After this the request expires and the time is freed." value={cfg.rules.pendingHoldHours} onChange={(n) => patchRules({ pendingHoldHours: n })} />
            </div>
          )}
        </div>
        <p className="mt-2 text-xs text-slate-600">Shortest and longest booking must be whole numbers of slots.</p>
      </section>

      <section aria-labelledby="prev" className={section}>
        <h2 id="prev" className={h2}>{mode === "create" ? "7. Preview" : "Preview"}</h2>
        <p className="mt-1 text-sm text-slate-700">This is what customers see this week, from the settings above.</p>
        <div className="mt-3">
          <VenuePreview config={cfg} />
        </div>
      </section>

      <div className="sticky bottom-0 z-10 -mx-4 mt-10 border-t border-slate-300 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.08)] md:-mx-8 md:px-8">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <p className="flex-1 text-sm" aria-live="polite">
            {saved ? "Saved. Customers see the changes now." : mode === "create" ? "Check the preview, then create your venue." : "Changes apply to new bookings right away."}
          </p>
          <button type="button" onClick={save} disabled={busy} className="h-12 rounded-lg bg-slate-900 px-6 text-base font-medium text-white disabled:opacity-60">
            {busy ? "Saving..." : mode === "create" ? "Create venue" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
