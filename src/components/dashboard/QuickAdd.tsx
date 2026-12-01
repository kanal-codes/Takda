"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { utcToLocalDate } from "@/lib/availability/tz";
import { dateKey, formatClock, formatDuration } from "@/lib/calendar/format";
import { planSelection } from "@/lib/calendar/selection";
import { toCalSlots } from "@/lib/calendar/week";
import { useAvailability } from "@/components/venue/useAvailability";

export interface QuickAddProps {
  slug: string;
  timezone: string;
  slotMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  dateKey: string;
  resources: { id: string; name: string }[];
  services: { id: string; name: string; durationMinutes: number }[];
}

type Fields = "customerName" | "customerPhone" | "customerEmail";
const FIELDS: Fields[] = ["customerName", "customerPhone", "customerEmail"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function chip(active: boolean) {
  return `min-h-11 rounded-full border px-4 text-sm font-medium ${
    active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-400 bg-white text-slate-900"
  }`;
}

export default function QuickAdd(props: QuickAddProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-11 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white"
      >
        Add booking
      </button>
      {open && <QuickAddDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function QuickAddDialog(props: QuickAddProps & { onClose: () => void }) {
  const { timezone, slotMinutes, minDurationMinutes, maxDurationMinutes } = props;
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const keyRef = useRef<string>(crypto.randomUUID());

  const [resourceId, setResourceId] = useState(props.resources[0].id);
  const [serviceId, setServiceId] = useState<string | null>(props.services[0]?.id ?? null);
  const [custom, setCustom] = useState(minDurationMinutes);
  const [startIso, setStartIso] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Fields, string>>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);

  const service = props.services.find((s) => s.id === serviceId) ?? null;
  const minutes = service ? service.durationMinutes : custom;
  const { slots, loading, error: loadError } = useAvailability(resourceId, props.dateKey, refresh);

  const starts = useMemo(() => {
    if (!slots) return [];
    const all = toCalSlots(slots, timezone);
    return all
      .filter((s) => s.state === "available" && dateKey(utcToLocalDate(s.start, timezone)) === props.dateKey)
      .filter(
        (s) =>
          planSelection({ slots: all, clicked: s, current: null, slotMinutes, mode: { kind: "fixed", minutes } }).ok
      );
  }, [slots, timezone, slotMinutes, minutes, props.dateKey]);

  const durations: number[] = [];
  for (let m = minDurationMinutes; m <= maxDurationMinutes; m += slotMinutes) durations.push(m);

  const selected = startIso && starts.some((s) => s.start.toISOString() === startIso) ? startIso : null;

  function validate(): boolean {
    const next: Partial<Record<Fields, string>> = {};
    if (!name.trim()) next.customerName = "Please enter a name.";
    if (!phone.trim() && !email.trim()) next.customerPhone = "Add a phone number or an email.";
    if (email.trim() && !EMAIL.test(email.trim())) next.customerEmail = "That email address doesn't look right.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!selected) {
      setBanner("Pick a start time.");
      return;
    }
    if (!validate()) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": keyRef.current },
        body: JSON.stringify({
          businessSlug: props.slug,
          resourceId,
          serviceId: service?.id,
          start: selected,
          durationMinutes: service ? undefined : minutes,
          customerName: name.trim(),
          customerPhone: phone.trim() || undefined,
          customerEmail: email.trim() || undefined,
          honeypot: "",
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok) {
        router.refresh();
        dialogRef.current?.close();
        return;
      }
      const code: string = json?.error ?? "INTERNAL";
      if (code === "SLOT_TAKEN") {
        setBanner("That time was just taken. Pick another.");
        setStartIso(null);
        keyRef.current = crypto.randomUUID();
        setRefresh((n) => n + 1);
      } else if (FIELDS.includes(json?.field)) {
        setErrors({ [json.field as Fields]: json.message });
      } else {
        setBanner(json?.message ?? "Something went wrong. Please try again.");
      }
    } catch {
      setBanner("Couldn't reach the server. Check your connection.");
    }
    setBusy(false);
  }

  const input =
    "h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";

  return (
    <dialog
      ref={dialogRef}
      onClose={props.onClose}
      aria-labelledby="qa-title"
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-0 text-slate-900 backdrop:bg-slate-900/50 sm:m-auto sm:rounded-2xl"
    >
      <form onSubmit={submit} noValidate className="p-5">
        <h2 id="qa-title" className="text-xl font-semibold">
          Add a booking
        </h2>

        {props.resources.length > 1 && (
          <div role="group" aria-label="Resource" className="mt-4 flex flex-wrap gap-2">
            {props.resources.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={r.id === resourceId}
                onClick={() => {
                  setResourceId(r.id);
                  setStartIso(null);
                }}
                className={chip(r.id === resourceId)}
              >
                {r.name}
              </button>
            ))}
          </div>
        )}

        <div role="group" aria-label="Length" className="mt-3 flex flex-wrap items-center gap-2">
          {props.services.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === serviceId}
              onClick={() => {
                setServiceId(s.id);
                setStartIso(null);
              }}
              className={chip(s.id === serviceId)}
            >
              {s.name} · {formatDuration(s.durationMinutes)}
            </button>
          ))}
          {props.services.length > 0 && (
            <button
              type="button"
              aria-pressed={serviceId === null}
              onClick={() => {
                setServiceId(null);
                setStartIso(null);
              }}
              className={chip(serviceId === null)}
            >
              Custom length
            </button>
          )}
          {serviceId === null && (
            <select
              aria-label="Length"
              value={custom}
              onChange={(e) => {
                setCustom(Number(e.target.value));
                setStartIso(null);
              }}
              className="h-11 rounded-lg border border-slate-400 bg-white px-2 text-sm"
            >
              {durations.map((m) => (
                <option key={m} value={m}>
                  {formatDuration(m)}
                </option>
              ))}
            </select>
          )}
        </div>

        <p className="mt-4 text-sm font-medium">Start time</p>
        {loading && <p className="mt-2 text-sm text-slate-600">Loading times...</p>}
        {loadError && !slots && (
          <p role="alert" className="mt-2 text-sm text-red-800">
            {loadError}
          </p>
        )}
        {slots && starts.length === 0 && (
          <p className="mt-2 text-sm text-slate-700">No free times on this day for that length.</p>
        )}
        <div role="group" aria-label="Start time" className="mt-2 flex flex-wrap gap-2">
          {starts.map((s) => {
            const iso = s.start.toISOString();
            return (
              <button
                key={iso}
                type="button"
                aria-pressed={iso === selected}
                onClick={() => setStartIso(iso)}
                className={`min-h-11 min-w-20 rounded-lg border px-3 text-sm font-medium ${
                  iso === selected
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-emerald-700 bg-emerald-50 text-emerald-900"
                }`}
              >
                {formatClock(s.start, timezone)}
              </button>
            );
          })}
        </div>

        {banner && (
          <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {banner}
          </p>
        )}

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="qa-name" className="mb-1 block text-sm font-medium">
              Name
            </label>
            <input id="qa-name" className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={100} aria-invalid={!!errors.customerName} />
            {errors.customerName && <p className="mt-1 text-sm text-red-800">{errors.customerName}</p>}
          </div>
          <div>
            <label htmlFor="qa-phone" className="mb-1 block text-sm font-medium">
              Phone
            </label>
            <input id="qa-phone" type="tel" inputMode="tel" className={input} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" aria-invalid={!!errors.customerPhone} />
            {errors.customerPhone && <p className="mt-1 text-sm text-red-800">{errors.customerPhone}</p>}
          </div>
          <div>
            <label htmlFor="qa-email" className="mb-1 block text-sm font-medium">
              Email <span className="font-normal text-slate-600">(optional, sends a confirmation)</span>
            </label>
            <input id="qa-email" type="email" inputMode="email" className={input} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" aria-invalid={!!errors.customerEmail} />
            {errors.customerEmail && <p className="mt-1 text-sm text-red-800">{errors.customerEmail}</p>}
          </div>
        </div>

        <div className="mt-5 flex gap-3">
          <button type="button" onClick={() => dialogRef.current?.close()} className="h-12 rounded-lg border border-slate-400 px-4 text-base font-medium">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="h-12 flex-1 rounded-lg bg-slate-900 text-base font-medium text-white disabled:opacity-60">
            {busy ? "Saving..." : "Save booking"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
