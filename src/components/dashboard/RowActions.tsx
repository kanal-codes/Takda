"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RowActions({ code, status }: { code: string; status: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);

  if (status !== "pending" && status !== "confirmed") return null;

  async function cancel() {
    setStep("busy");
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${code}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      if (res.ok) {
        router.refresh();
        return;
      }
      const json = await res.json().catch(() => null);
      setError(json?.message ?? "Something went wrong. Please try again.");
    } catch {
      setError("Couldn't reach the server.");
    }
    setStep("idle");
  }

  if (step === "idle") {
    return (
      <div>
        <button
          type="button"
          onClick={() => setStep("confirm")}
          className="h-10 rounded-lg border border-red-700 px-3 text-sm font-medium text-red-800"
        >
          Cancel
        </button>
        {error && <p role="alert" className="mt-1 text-xs text-red-800">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setStep("idle")}
        disabled={step === "busy"}
        className="h-10 rounded-lg border border-slate-400 px-3 text-sm font-medium disabled:opacity-60"
      >
        Keep
      </button>
      <button
        type="button"
        onClick={cancel}
        disabled={step === "busy"}
        className="h-10 rounded-lg bg-red-800 px-3 text-sm font-medium text-white disabled:opacity-60"
      >
        {step === "busy" ? "Cancelling..." : "Yes, cancel"}
      </button>
    </div>
  );
}
