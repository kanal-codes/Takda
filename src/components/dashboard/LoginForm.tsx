"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: authError } = await createClient().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authError) {
      setError("That email and password don't match.");
      setBusy(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  const input =
    "h-12 w-full rounded-lg border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-4">
      <div>
        <label htmlFor="li-email" className="mb-1 block text-sm font-medium">
          Email
        </label>
        <input
          id="li-email"
          type="email"
          inputMode="email"
          autoComplete="username"
          className={input}
          aria-invalid={!!error}
          aria-describedby={error ? "li-error" : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="li-password" className="mb-1 block text-sm font-medium">
          Password
        </label>
        <input
          id="li-password"
          type="password"
          autoComplete="current-password"
          className={input}
          aria-invalid={!!error}
          aria-describedby={error ? "li-error" : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div className="mt-1 flex justify-end">
          <Link
            href="/forgot-password"
            className="flex h-11 items-center rounded-lg px-1 text-sm font-medium text-text-body underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700"
          >
            Forgot password?
          </Link>
        </div>
      </div>
      {error && (
        <p id="li-error" role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="h-12 w-full rounded-lg bg-ink text-base font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
      >
        {busy ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
