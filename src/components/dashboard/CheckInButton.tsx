"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import CheckInResultCard, { readCheckInResponse, type CheckInOutcome } from "./CheckInResult";

/* The Check in button on /checkin/[code] for signed-in staff. */
export default function CheckInButton({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<CheckInOutcome | null>(null);

  async function checkIn() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      setOutcome(await readCheckInResponse(res));
      if (res.ok) router.refresh();
    } catch {
      setOutcome({ kind: "error", message: "Couldn't reach the server. Check your connection." });
    }
    setBusy(false);
  }

  if (outcome) return <CheckInResultCard outcome={outcome} />;

  return (
    <button
      type="button"
      onClick={() => void checkIn()}
      disabled={busy}
      className="h-14 w-full rounded-lg bg-ink text-lg font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
    >
      {busy ? "Checking in..." : "Check in"}
    </button>
  );
}
