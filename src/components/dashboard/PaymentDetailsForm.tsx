"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  MAX_METHODS,
  MAX_NOTES,
  METHOD_LABEL,
  PAYMENT_METHOD_TYPES,
  type PaymentDetails,
  type PaymentMethodType,
} from "@/lib/venue/payment";

interface Row {
  key: number;
  method: PaymentMethodType;
  label: string;
  accountName: string;
  accountNumber: string;
}

const input =
  "h-12 w-full rounded-lg border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";

export default function PaymentDetailsForm({ slug, initial }: { slug: string; initial: PaymentDetails }) {
  const router = useRouter();
  const nextKey = useRef(initial.methods.length);
  const [rows, setRows] = useState<Row[]>(initial.methods.map((m, i) => ({ key: i, ...m })));
  const [notes, setNotes] = useState(initial.notes);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  function update(index: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, ...patch } : r)));
    setSaved(false);
  }

  function add() {
    setRows((rs) => [...rs, { key: nextKey.current++, method: "gcash", label: "", accountName: "", accountNumber: "" }]);
    setSaved(false);
  }

  function remove(index: number) {
    setRows((rs) => rs.filter((_, i) => i !== index));
    setProblems({});
    setSaved(false);
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setBanner(null);
    setProblems({});
    try {
      const res = await fetch(`/api/dashboard/venues/${encodeURIComponent(slug)}/payment`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          methods: rows.map(({ method, label, accountName, accountNumber }) => ({ method, label, accountName, accountNumber })),
          notes,
        }),
      });
      if (res.ok) {
        setSaved(true);
        router.refresh();
      } else {
        const json = await res.json().catch(() => null);
        const list: { path: string; message: string }[] = Array.isArray(json?.errors) ? json.errors : [];
        if (list.length > 0) {
          const map: Record<string, string> = {};
          for (const p of list) if (!map[p.path]) map[p.path] = p.message;
          setProblems(map);
          setBanner(`Please fix ${list.length === 1 ? "this" : "these"} first.`);
        } else {
          setBanner(json?.message ?? "Something went wrong. Please try again.");
        }
      }
    } catch {
      setBanner("Couldn't reach the server. Check your connection.");
    }
    setBusy(false);
  }

  return (
    <div>
      <p className="max-w-prose text-text-body">
        Where customers send their payment. Check each number twice: a wrong digit sends their money to someone else.
        This isn&apos;t shown to customers yet. It will appear once online payments are switched on for your venue.
      </p>

      {banner && (
        <div role="alert" className="mt-5 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950">
          <p className="font-medium">{banner}</p>
          {Object.values(problems).length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {Object.values(problems).slice(0, 8).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ul className="mt-6 space-y-4">
        {rows.map((r, i) => {
          const needsLabel = r.method === "bank" || r.method === "other";
          const id = `pm-${r.key}`;
          const err = (field: string) => problems[`methods.${i}.${field}`];
          return (
            <li key={r.key}>
              <fieldset className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <legend className="px-1 text-sm font-semibold">Payment method {i + 1}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${id}-type`} className="mb-1 block text-sm font-medium">
                      Type
                    </label>
                    <select
                      id={`${id}-type`}
                      className={input}
                      value={r.method}
                      onChange={(e) => update(i, { method: e.target.value as PaymentMethodType })}
                    >
                      {PAYMENT_METHOD_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {METHOD_LABEL[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  {needsLabel && (
                    <div>
                      <label htmlFor={`${id}-label`} className="mb-1 block text-sm font-medium">
                        {r.method === "bank" ? "Bank name" : "Name of the method"}
                      </label>
                      <input
                        id={`${id}-label`}
                        className={input}
                        value={r.label}
                        maxLength={60}
                        aria-invalid={!!err("label")}
                        onChange={(e) => update(i, { label: e.target.value })}
                      />
                      {err("label") && <p className="mt-1 text-sm text-red-800">{err("label")}</p>}
                    </div>
                  )}
                  <div>
                    <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium">
                      Account name
                    </label>
                    <input
                      id={`${id}-name`}
                      className={input}
                      value={r.accountName}
                      maxLength={100}
                      autoComplete="off"
                      aria-invalid={!!err("accountName")}
                      onChange={(e) => update(i, { accountName: e.target.value })}
                    />
                    {err("accountName") && <p className="mt-1 text-sm text-red-800">{err("accountName")}</p>}
                  </div>
                  <div>
                    <label htmlFor={`${id}-number`} className="mb-1 block text-sm font-medium">
                      {r.method === "gcash" || r.method === "maya" ? "Mobile number" : "Account number"}
                    </label>
                    <input
                      id={`${id}-number`}
                      className={input}
                      value={r.accountNumber}
                      maxLength={60}
                      inputMode="text"
                      autoComplete="off"
                      aria-invalid={!!err("accountNumber")}
                      onChange={(e) => update(i, { accountNumber: e.target.value })}
                    />
                    {err("accountNumber") && <p className="mt-1 text-sm text-red-800">{err("accountNumber")}</p>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className="mt-4 h-11 rounded-lg border border-input bg-white px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Remove payment method {i + 1}
                </button>
              </fieldset>
            </li>
          );
        })}
      </ul>

      {rows.length === 0 && (
        <p className="mt-6 rounded-lg border border-slate-200 bg-white p-5 text-text-body">No payment methods yet.</p>
      )}

      <button
        type="button"
        onClick={add}
        disabled={rows.length >= MAX_METHODS}
        className="mt-4 h-11 rounded-lg border border-input bg-white px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
      >
        {rows.length >= MAX_METHODS ? `Up to ${MAX_METHODS} methods` : "Add a payment method"}
      </button>

      <div className="mt-8">
        <label htmlFor="pm-notes" className="mb-1 block text-sm font-medium">
          Notes for customers <span className="font-normal text-text-muted">(optional)</span>
        </label>
        <textarea
          id="pm-notes"
          rows={4}
          maxLength={MAX_NOTES}
          value={notes}
          aria-invalid={!!problems.notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setSaved(false);
          }}
          placeholder="For example: put your booking code in the message, and send a screenshot after paying."
          className="w-full rounded-lg border border-input bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700"
        />
        <p className="mt-1 text-xs text-text-muted">{notes.length} of {MAX_NOTES}</p>
        {problems.notes && <p className="mt-1 text-sm text-red-800">{problems.notes}</p>}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="h-12 rounded-lg bg-ink px-6 text-base font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
        >
          {busy ? "Saving..." : "Save payment details"}
        </button>
        <p role="status" className="text-sm">
          {saved ? "Saved." : ""}
        </p>
      </div>
    </div>
  );
}
