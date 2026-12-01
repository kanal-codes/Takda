"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const value = email.trim();
    if (!EMAIL.test(value)) {
      setError("That email address doesn't look right.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value }),
      });
      if (res.ok) {
        setSentTo(value);
      } else if (res.status === 429) {
        const json = await res.json().catch(() => null);
        const mins = Math.max(1, Math.ceil((json?.retryAfter ?? 600) / 60));
        setError(`Too many requests. Try again in about ${mins} minute${mins === 1 ? "" : "s"}.`);
      } else if (res.status === 422) {
        setError("That email address doesn't look right.");
      } else {
        setError("Something went wrong. Please try again.");
      }
    } catch {
      setError("Couldn't reach the server. Check your connection.");
    }
    setBusy(false);
  }

  if (sentTo) {
    return (
      <div className="mt-6" role="status">
        <p className="text-text-body">
          If there&apos;s an account for <span className="font-medium text-ink">{sentTo}</span>, we&apos;ve emailed a link to
          choose a new password. Check your spam folder if it doesn&apos;t show up in a few minutes.
        </p>
        <Link
          href="/login"
          className="mt-5 flex h-12 w-full items-center justify-center rounded-lg border border-input bg-white text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-4">
      <div>
        <label htmlFor="fp-email" className="mb-1 block text-sm font-medium">
          Email
        </label>
        <input
          id="fp-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          aria-invalid={!!error}
          className="h-12 w-full rounded-lg border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="h-12 w-full rounded-lg bg-ink text-base font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
      >
        {busy ? "Sending..." : "Send reset link"}
      </button>
      <Link
        href="/login"
        className="flex h-11 items-center justify-center rounded-lg text-sm font-medium text-text-body underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700"
      >
        Back to sign in
      </Link>
    </form>
  );
}
