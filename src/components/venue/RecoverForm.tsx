"use client";

import { useState, type FormEvent } from "react";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RecoverForm({ slug }: { slug: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) {
      setError("That email address doesn't look right.");
      return;
    }
    setError(null);
    setState("busy");
    try {
      const res = await fetch("/api/bookings/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessSlug: slug, email: email.trim() }),
      });
      if (res.status === 429) {
        setError("Too many requests. Please try again in a while.");
        setState("idle");
        return;
      }
      setState("sent");
    } catch {
      setError("Couldn't reach the server. Check your connection.");
      setState("idle");
    }
  }

  return (
    <details className="mt-12 rounded-lg border border-slate-300 p-4">
      <summary className="cursor-pointer text-sm font-medium">Find my booking</summary>
      {state === "sent" ? (
        <p role="status" className="mt-3 text-sm text-slate-700">
          If that email has upcoming bookings here, we&apos;ve sent the links. Check your spam folder too.
        </p>
      ) : (
        <form onSubmit={submit} noValidate className="mt-3">
          <label htmlFor="rec-email" className="mb-1 block text-sm">
            The email you booked with
          </label>
          <div className="flex gap-2">
            <input
              id="rec-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? "rec-err" : undefined}
              className="h-12 min-w-0 flex-1 rounded-lg border border-input bg-white px-3 text-base"
            />
            <button
              type="submit"
              disabled={state === "busy"}
              className="h-12 rounded-lg bg-slate-900 px-4 text-base font-medium text-white disabled:opacity-60"
            >
              {state === "busy" ? "Sending..." : "Send links"}
            </button>
          </div>
          {error && (
            <p id="rec-err" role="alert" className="mt-2 text-sm text-red-800">
              {error}
            </p>
          )}
        </form>
      )}
    </details>
  );
}
