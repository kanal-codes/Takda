"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { SignOutIcon } from "./navIcons";

/**
 * Stays in the "Signing out..." state until the redirect lands, so a slow
 * connection never looks like a dead button. If sign-out itself fails the
 * button comes back with a message.
 *
 * tone="dark" is for the ink shell; compact shows only the icon (collapsed
 * sidebar) and keeps an accessible name.
 */
export default function SignOutButton({
  tone = "light",
  compact = false,
}: {
  tone?: "light" | "dark";
  compact?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
    } catch {
      setBusy(false);
      setFailed(true);
      return;
    }
    router.replace("/login");
    router.refresh();
  }

  const look =
    tone === "dark"
      ? "border-input bg-transparent text-white hover:bg-ink-raised focus-visible:outline-white"
      : "border-input bg-white focus-visible:outline-blue-700";
  const label = busy ? "Signing out..." : "Sign out";

  return (
    <div className={`flex flex-col gap-1 ${compact ? "items-center" : "items-stretch"}`}>
      <button
        type="button"
        onClick={() => void signOut()}
        disabled={busy}
        aria-busy={busy}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
        className={`flex h-11 items-center justify-center gap-2 rounded-lg border text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${look} ${
          compact ? "w-11" : "px-4"
        }`}
      >
        {compact ? <SignOutIcon /> : label}
      </button>
      {failed && (
        <p role="alert" className={`text-xs ${tone === "dark" ? "text-red-300" : "text-red-800"}`}>
          Couldn&apos;t sign out. Check your connection and try again.
        </p>
      )}
    </div>
  );
}
