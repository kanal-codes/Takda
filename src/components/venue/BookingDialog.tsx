"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { utcToLocalDate } from "@/lib/availability/tz";
import { formatDayLabel, formatDuration, formatTimeRange } from "@/lib/calendar/format";
import { minutesOf, type Selection } from "@/lib/calendar/selection";
import type { Alternative, PublicResource, PublicServiceItem, PublicVenue } from "./types";

const MIN_SUBMIT_MS = 3_200;

export interface Target {
  resourceId: string;
  resourceName: string;
  start: Date;
  end: Date;
}

interface Props {
  venue: PublicVenue;
  resource: PublicResource;
  service: PublicServiceItem | null;
  selection: Selection;
  onConflict: () => void;
  onBooked: (target: Target) => void;
  onClose: () => void;
}

type Fields = "customerName" | "customerEmail" | "customerPhone";
type Done = { code: string; status: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELD_NAMES: Fields[] = ["customerName", "customerEmail", "customerPhone"];
const nowMs = () => performance.now();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type TokenResult = { ok: true; token: string } | { ok: false; message: string };

async function requestToken(): Promise<TokenResult> {
  try {
    const res = await fetch("/api/booking-form-token", { cache: "no-store" });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.token) return { ok: true, token: json.token };
    return { ok: false, message: json?.message ?? "Something went wrong. Please try again." };
  } catch {
    return { ok: false, message: "Couldn't reach the server. Check your connection." };
  }
}

export default function BookingDialog(props: Props) {
  const { venue, service } = props;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const keyRef = useRef<string>(crypto.randomUUID());
  const tokenRef = useRef<{ value: string; at: number } | null>(null);

  const [target, setTarget] = useState<Target>({
    resourceId: props.resource.id,
    resourceName: props.resource.name,
    start: props.selection.start,
    end: props.selection.end,
  });
  const [tokenReady, setTokenReady] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Fields, string>>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<Alternative[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);

  function applyToken(result: TokenResult) {
    if (result.ok) {
      tokenRef.current = { value: result.token, at: nowMs() };
      setTokenReady(true);
    } else {
      setBanner(result.message);
    }
  }

  function reloadToken() {
    tokenRef.current = null;
    setTokenReady(false);
    void requestToken().then(applyToken);
  }

  useEffect(() => {
    let cancelled = false;
    void requestToken().then((result) => {
      if (!cancelled) applyToken(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const day = formatDayLabel(utcToLocalDate(target.start, venue.timezone));
  const when = formatTimeRange(target.start, target.end, venue.timezone);
  const minutes = minutesOf(target);

  function validate(): boolean {
    const next: Partial<Record<Fields, string>> = {};
    if (!name.trim()) next.customerName = "Please enter your name.";
    if (!email.trim()) next.customerEmail = "Please enter your email.";
    else if (!EMAIL.test(email.trim())) next.customerEmail = "That email address doesn't look right.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !tokenRef.current || !validate()) return;
    setBusy(true);
    setBanner(null);
    setAlternatives([]);

    const wait = tokenRef.current.at + MIN_SUBMIT_MS - nowMs();
    if (wait > 0) await sleep(wait);

    let res: Response;
    try {
      res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": keyRef.current },
        body: JSON.stringify({
          businessSlug: venue.slug,
          resourceId: target.resourceId,
          serviceId: service?.id,
          start: target.start.toISOString(),
          durationMinutes: service ? undefined : minutes,
          customerName: name.trim(),
          customerEmail: email.trim(),
          customerPhone: phone.trim() || undefined,
          honeypot,
          formToken: tokenRef.current.value,
        }),
      });
    } catch {
      setBanner("Couldn't reach the server. Check your connection and try again.");
      setBusy(false);
      return;
    }

    const json = await res.json().catch(() => null);
    setBusy(false);

    if (res.ok) {
      setDone({ code: json?.code ?? "", status: json?.status ?? "confirmed" });
      props.onBooked(target);
      return;
    }

    const code: string = json?.error ?? "INTERNAL";
    const message: string = json?.message ?? "Something went wrong. Please try again.";

    if (code === "SLOT_TAKEN") {
      setBanner(message);
      setAlternatives(json?.alternatives ?? []);
      props.onConflict();
    } else if (code === "RATE_LIMITED") {
      const mins = Math.max(1, Math.ceil((json?.retryAfter ?? 60) / 60));
      setBanner(`Too many attempts. Please try again in about ${mins} minute${mins === 1 ? "" : "s"}.`);
    } else if (code === "FORM_EXPIRED" || code === "TOO_FAST") {
      setBanner(message);
      reloadToken();
    } else if (FIELD_NAMES.includes(json?.field)) {
      setErrors({ [json.field as Fields]: message });
    } else {
      setBanner(message);
      if (res.status === 422) props.onConflict();
    }
  }

  function pickAlternative(a: Alternative) {
    keyRef.current = crypto.randomUUID();
    setTarget({
      resourceId: a.resourceId ?? target.resourceId,
      resourceName: a.resourceName ?? target.resourceName,
      start: new Date(a.start),
      end: new Date(a.end),
    });
    setBanner(null);
    setAlternatives([]);
  }

  const input =
    "h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";

  return (
    <dialog
      ref={dialogRef}
      onClose={props.onClose}
      aria-labelledby="booking-title"
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-0 text-slate-900 backdrop:bg-slate-900/50 sm:m-auto sm:rounded-2xl"
    >
      <div className="p-5">
        {done ? (
          <div>
            <h2 id="booking-title" className="text-xl font-semibold">
              {done.status === "pending" ? "Request sent" : "You're booked"}
            </h2>
            <p className="mt-1 text-slate-700">
              {done.status === "pending"
                ? "The venue needs to approve this request. We'll hold the time while they decide."
                : "Your time is reserved."}
            </p>
            <dl className="mt-4 space-y-1 rounded-lg bg-slate-50 p-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Venue</dt>
                <dd className="text-right font-medium">{venue.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">{target.resourceName}</dt>
                <dd className="text-right font-medium">
                  {day}, {when}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-slate-700">
              We&apos;re emailing the details to <span className="font-medium">{email.trim()}</span>. Check your
              spam folder if you don&apos;t see it.
            </p>
            {done.code && (
              <div className="mt-4 text-center">
                <p className="text-sm text-slate-600">Booking code</p>
                <p className="font-mono text-3xl font-semibold tracking-widest">{done.code}</p>
                <p className="mt-1 text-sm text-slate-600">Keep this code. It identifies your booking.</p>
              </div>
            )}
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="mt-5 h-12 w-full rounded-lg bg-slate-900 text-base font-medium text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <h2 id="booking-title" className="text-xl font-semibold">
              Confirm your booking
            </h2>
            <p className="mt-1 text-slate-700" aria-live="polite">
              {target.resourceName}, {day}, {when} ({formatDuration(minutes)})
              {service?.pricePhp != null && ` · ₱${service.pricePhp.toLocaleString("en-PH")}`}
            </p>

            {banner && (
              <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
                {banner}
              </p>
            )}

            {alternatives.length > 0 && (
              <div className="mt-3">
                <p className="text-sm font-medium">Nearby times that are free:</p>
                <ul className="mt-2 space-y-2">
                  {alternatives.map((a) => (
                    <li key={`${a.resourceId ?? ""}${a.start}`}>
                      <button
                        type="button"
                        onClick={() => pickAlternative(a)}
                        className="min-h-12 w-full rounded-lg border border-emerald-700 bg-emerald-50 px-3 text-left text-sm text-emerald-900"
                      >
                        {formatDayLabel(utcToLocalDate(new Date(a.start), venue.timezone))},{" "}
                        {formatTimeRange(new Date(a.start), new Date(a.end), venue.timezone)}
                        {a.resourceName ? ` · ${a.resourceName}` : ""}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="bk-name" className="mb-1 block text-sm font-medium">
                  Name
                </label>
                <input
                  id="bk-name"
                  className={input}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  maxLength={100}
                  aria-invalid={!!errors.customerName}
                  aria-describedby={errors.customerName ? "bk-name-err" : undefined}
                />
                {errors.customerName && (
                  <p id="bk-name-err" className="mt-1 text-sm text-red-800">
                    {errors.customerName}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="bk-email" className="mb-1 block text-sm font-medium">
                  Email
                </label>
                <input
                  id="bk-email"
                  type="email"
                  inputMode="email"
                  className={input}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  aria-invalid={!!errors.customerEmail}
                  aria-describedby={errors.customerEmail ? "bk-email-err" : undefined}
                />
                {errors.customerEmail && (
                  <p id="bk-email-err" className="mt-1 text-sm text-red-800">
                    {errors.customerEmail}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="bk-phone" className="mb-1 block text-sm font-medium">
                  Phone <span className="font-normal text-slate-600">(optional)</span>
                </label>
                <input
                  id="bk-phone"
                  type="tel"
                  inputMode="tel"
                  className={input}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  aria-invalid={!!errors.customerPhone}
                  aria-describedby={errors.customerPhone ? "bk-phone-err" : undefined}
                />
                {errors.customerPhone && (
                  <p id="bk-phone-err" className="mt-1 text-sm text-red-800">
                    {errors.customerPhone}
                  </p>
                )}
              </div>
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Leave this empty
                  <input
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="h-12 rounded-lg border border-slate-400 px-4 text-base font-medium"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy || !tokenReady}
                className="h-12 flex-1 rounded-lg bg-slate-900 text-base font-medium text-white disabled:opacity-60"
              >
                {busy ? "Booking..." : "Book this time"}
              </button>
            </div>

            <p className="mt-3 text-xs text-slate-600">
              We use your details only to manage this booking. Read our{" "}
              <a href="/privacy" target="_blank" rel="noopener" className="underline">
                privacy notice
              </a>
              .
            </p>
          </form>
        )}
      </div>
    </dialog>
  );
}
