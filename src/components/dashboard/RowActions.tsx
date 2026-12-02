"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Kind = "cancel" | "no_show" | "decline";

const COPY: Record<Kind, { ask: string; yes: string; busy: string; button: string }> = {
  cancel: { ask: "Cancel this booking?", yes: "Yes, cancel", busy: "Cancelling...", button: "Cancel" },
  no_show: { ask: "Mark as no-show?", yes: "Yes, no-show", busy: "Saving...", button: "No-show" },
  decline: { ask: "Decline this request?", yes: "Yes, decline", busy: "Declining...", button: "Decline" },
};

/*
 * Day-list actions. Pending requests get Approve and Decline (approval mode).
 * Check in works without the QR (a customer with a dead
 * phone), but only inside the same window the scanner uses; the server
 * decides, `canCheckIn` and `canNoShow` only hide buttons that cannot work.
 */
export default function RowActions({
  code,
  status,
  canCheckIn = false,
  canNoShow = false,
}: {
  code: string;
  status: string;
  canCheckIn?: boolean;
  canNoShow?: boolean;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<Kind | null>(null);
  const [busy, setBusy] = useState<"check_in" | "approve" | Kind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isPending = status === "pending";
  // A pending request is answered with Approve or Decline; Cancel is for confirmed bookings.
  const canCancel = status === "confirmed";
  if (!isPending && !canCancel && !canCheckIn && !canNoShow) return null;

  async function run(kind: "check_in" | "approve" | Kind) {
    setBusy(kind);
    setError(null);
    try {
      const res =
        kind === "check_in"
          ? await fetch("/api/checkin", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ code }),
            })
          : await fetch(`/api/bookings/${code}/transition`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: kind }),
            });
      if (res.ok) {
        setConfirm(null);
        router.refresh();
      } else {
        const json = await res.json().catch(() => null);
        setError(json?.message ?? "Something went wrong. Please try again.");
      }
    } catch {
      setError("Couldn't reach the server.");
    }
    setBusy(null);
  }

  if (confirm) {
    const c = COPY[confirm];
    return (
      <div>
        <p className="mb-2 text-sm font-medium">{c.ask}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirm(null)}
            disabled={busy !== null}
            className="h-10 rounded-lg border border-input bg-white px-3 text-sm font-medium disabled:opacity-60"
          >
            Keep
          </button>
          <button
            type="button"
            onClick={() => void run(confirm)}
            disabled={busy !== null}
            className="h-10 rounded-lg bg-red-800 px-3 text-sm font-medium text-white disabled:opacity-60"
          >
            {busy === confirm ? c.busy : c.yes}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-1 text-xs text-red-800">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {isPending && (
          <>
            <button
              type="button"
              onClick={() => void run("approve")}
              disabled={busy !== null}
              className="h-10 rounded-lg bg-ink px-4 text-sm font-medium text-white disabled:opacity-60"
            >
              {busy === "approve" ? "Approving..." : "Approve"}
            </button>
            <button
              type="button"
              onClick={() => setConfirm("decline")}
              className="h-10 rounded-lg border border-red-700 bg-white px-3 text-sm font-medium text-red-800"
            >
              {COPY.decline.button}
            </button>
          </>
        )}
        {canCheckIn && (
          <button
            type="button"
            onClick={() => void run("check_in")}
            disabled={busy !== null}
            className="h-10 rounded-lg bg-ink px-4 text-sm font-medium text-white disabled:opacity-60"
          >
            {busy === "check_in" ? "Checking in..." : "Check in"}
          </button>
        )}
        {canNoShow && (
          <button
            type="button"
            onClick={() => setConfirm("no_show")}
            className="h-10 rounded-lg border border-input bg-white px-3 text-sm font-medium"
          >
            {COPY.no_show.button}
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            onClick={() => setConfirm("cancel")}
            className="h-10 rounded-lg border border-red-700 bg-white px-3 text-sm font-medium text-red-800"
          >
            {COPY.cancel.button}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
