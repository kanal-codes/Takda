"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export interface BlackoutItem {
  id: string;
  label: string;
  where: string;
  reason: string | null;
}

interface Props {
  slug: string;
  todayKey: string;
  resources: { id: string; name: string }[];
  items: BlackoutItem[];
}

const field =
  "h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";

export default function BlackoutManager({ slug, todayKey, resources, items }: Props) {
  const router = useRouter();
  const [resourceId, setResourceId] = useState("");
  const [fromDate, setFromDate] = useState(todayKey);
  const [toDate, setToDate] = useState(todayKey);
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState("13:00");
  const [endTime, setEndTime] = useState("15:00");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/blackouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessSlug: slug, resourceId: resourceId || null, fromDate, toDate, allDay, startTime, endTime, reason }),
      });
      if (res.ok) {
        setReason("");
        router.refresh();
      } else {
        const json = await res.json().catch(() => null);
        setError(json?.message ?? "Something went wrong. Please try again.");
      }
    } catch {
      setError("Couldn't reach the server. Check your connection.");
    }
    setBusy(false);
  }

  async function remove(id: string) {
    setRemoving(id);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/blackouts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessSlug: slug, id }),
      });
      if (res.ok) router.refresh();
      else setError("Couldn't remove that closure. Please try again.");
    } catch {
      setError("Couldn't reach the server. Check your connection.");
    }
    setRemoving(null);
  }

  return (
    <div>
      <form onSubmit={add} className="rounded-lg border border-slate-300 p-4" noValidate>
        <h3 className="font-semibold">Add a closure</h3>
        <p className="mt-1 text-sm text-slate-700">Customers can&apos;t book these times. Existing bookings are not cancelled.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="bo-from" className="mb-1 block text-sm font-medium">From</label>
            <input id="bo-from" type="date" className={field} value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); if (e.target.value > toDate) setToDate(e.target.value); }} />
          </div>
          <div>
            <label htmlFor="bo-to" className="mb-1 block text-sm font-medium">To (including)</label>
            <input id="bo-to" type="date" className={field} value={toDate} min={fromDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
          All day
        </label>
        {!allDay && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bo-st" className="mb-1 block text-sm font-medium">Starts at</label>
              <input id="bo-st" type="time" className={field} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div>
              <label htmlFor="bo-et" className="mb-1 block text-sm font-medium">Ends at</label>
              <input id="bo-et" type="time" className={field} value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
        )}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="bo-res" className="mb-1 block text-sm font-medium">Applies to</label>
            <select id="bo-res" className={field} value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
              <option value="">Everything</option>
              {resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="bo-why" className="mb-1 block text-sm font-medium">Reason (optional)</label>
            <input id="bo-why" className={field} value={reason} maxLength={100} onChange={(e) => setReason(e.target.value)} placeholder="Rain, holiday, repairs" />
          </div>
        </div>
        {error && <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
        <button type="submit" disabled={busy} className="mt-4 h-12 rounded-lg bg-slate-900 px-5 text-base font-medium text-white disabled:opacity-60">
          {busy ? "Adding..." : "Add closure"}
        </button>
      </form>

      <h3 className="mt-8 font-semibold">Current and upcoming</h3>
      {items.length === 0 ? (
        <p className="mt-2 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">No closures. Customers can book during all opening hours.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 p-3">
              <div>
                <p className="font-medium">{b.label}</p>
                <p className="text-sm text-slate-700">{b.where}{b.reason ? ` · ${b.reason}` : ""}</p>
              </div>
              <button type="button" onClick={() => remove(b.id)} disabled={removing === b.id}
                className="h-10 rounded-lg border border-red-700 px-3 text-sm font-medium text-red-800 disabled:opacity-60">
                {removing === b.id ? "Removing..." : "Remove"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
