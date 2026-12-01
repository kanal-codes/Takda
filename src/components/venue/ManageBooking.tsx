"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { utcToLocalDate } from "@/lib/availability/tz";
import { formatDayLabel, formatTimeRange } from "@/lib/calendar/format";

interface Info {
  businessName: string;
  resourceName: string;
  timezone: string;
  start: string;
  end: string;
  status: string;
}

type Load = { kind: "loading" } | { kind: "missing" } | { kind: "error"; message: string } | { kind: "ok"; info: Info };

const STATUS_TEXT: Record<string, string> = {
  pending: "Waiting for the venue to approve",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  completed: "Completed",
  cancelled: "Cancelled",
  declined: "Declined",
  no_show: "Marked as no-show",
};

function subscribeHash(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

function readToken(): string {
  return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
}

export default function ManageBooking({ code }: { code: string }) {
  const token = useSyncExternalStore(subscribeHash, readToken, () => "");
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/bookings/${encodeURIComponent(code)}/public`, { signal: ac.signal, cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (res.status === 404) return setLoad({ kind: "missing" });
        if (!res.ok) return setLoad({ kind: "error", message: json?.message ?? "Something went wrong." });
        setLoad({ kind: "ok", info: json as Info });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setLoad({ kind: "error", message: "Couldn't reach the server." });
      });
    return () => ac.abort();
  }, [code]);

  async function cancel() {
    setStep("busy");
    setMessage(null);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(code)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manageToken: token }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok) {
        setLoad((l) => (l.kind === "ok" ? { kind: "ok", info: { ...l.info, status: "cancelled" } } : l));
        setMessage("Your booking is cancelled. The time is free again.");
        setStep("idle");
        return;
      }
      setMessage(json?.message ?? "Something went wrong. Please try again.");
    } catch {
      setMessage("Couldn't reach the server. Check your connection and try again.");
    }
    setStep("idle");
  }

  if (load.kind === "loading") {
    return <div aria-busy="true" aria-label="Loading booking" className="h-48 animate-pulse rounded-lg bg-slate-100" />;
  }
  if (load.kind === "missing") {
    return (
      <div>
        <h1 className="text-2xl font-semibold">We couldn&apos;t find that booking</h1>
        <p className="mt-2 text-slate-700">Check the link in your email and try again.</p>
      </div>
    );
  }
  if (load.kind === "error") {
    return (
      <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-900">
        {load.message}
      </p>
    );
  }

  const { info } = load;
  const start = new Date(info.start);
  const end = new Date(info.end);
  const cancellable = info.status === "pending" || info.status === "confirmed";

  return (
    <div>
      <h1 className="text-2xl font-semibold">Your booking</h1>
      <dl className="mt-4 space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-slate-600">Venue</dt>
          <dd className="text-right font-medium">{info.businessName}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate-600">{info.resourceName}</dt>
          <dd className="text-right font-medium">
            {formatDayLabel(utcToLocalDate(start, info.timezone))}, {formatTimeRange(start, end, info.timezone)}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate-600">Status</dt>
          <dd className="text-right font-medium">{STATUS_TEXT[info.status] ?? info.status}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate-600">Booking code</dt>
          <dd className="text-right font-mono font-medium tracking-widest">{code.toUpperCase()}</dd>
        </div>
      </dl>

      {message && (
        <p role="status" className="mt-4 rounded-lg border border-slate-300 bg-white p-3 text-sm">
          {message}
        </p>
      )}

      {cancellable && !token && (
        <p className="mt-4 text-sm text-slate-700">
          To cancel, open the link from your confirmation email. Lost it? Use &quot;Find my booking&quot; on the
          venue page.
        </p>
      )}

      {cancellable && token && step === "idle" && (
        <button
          type="button"
          onClick={() => setStep("confirm")}
          className="mt-5 h-12 w-full rounded-lg border border-red-700 text-base font-medium text-red-800"
        >
          Cancel this booking
        </button>
      )}

      {cancellable && token && step !== "idle" && (
        <div className="mt-5 rounded-lg border border-red-300 bg-red-50 p-4">
          <p className="font-medium text-red-950">Cancel this booking?</p>
          <div className="mt-3 flex gap-3">
            <button
              type="button"
              onClick={() => setStep("idle")}
              disabled={step === "busy"}
              className="h-12 flex-1 rounded-lg border border-slate-400 bg-white text-base font-medium disabled:opacity-60"
            >
              Keep it
            </button>
            <button
              type="button"
              onClick={cancel}
              disabled={step === "busy"}
              className="h-12 flex-1 rounded-lg bg-red-800 text-base font-medium text-white disabled:opacity-60"
            >
              {step === "busy" ? "Cancelling..." : "Yes, cancel"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
