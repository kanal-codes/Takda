"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== again) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().auth.updateUser({ password });
    if (err) {
      setError("This link has expired. Go back to sign in and use \"Forgot password?\" to get a new one.");
      setBusy(false);
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }

  const input =
    "h-12 w-full rounded-lg border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700";

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-4">
      <div>
        <label htmlFor="sp-pw" className="mb-1 block text-sm font-medium">New password</label>
        <input id="sp-pw" type="password" autoComplete="new-password" className={input} value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div>
        <label htmlFor="sp-pw2" className="mb-1 block text-sm font-medium">Type it again</label>
        <input id="sp-pw2" type="password" autoComplete="new-password" className={input} value={again} onChange={(e) => setAgain(e.target.value)} />
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      <button type="submit" disabled={busy} className="h-12 w-full rounded-lg bg-slate-900 text-base font-medium text-white disabled:opacity-60">
        {busy ? "Saving..." : "Save password"}
      </button>
    </form>
  );
}
