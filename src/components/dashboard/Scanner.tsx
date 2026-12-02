"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { extractBookingCode } from "@/lib/booking/checkInCode";
import CheckInResultCard, { readCheckInResponse, type CheckInOutcome } from "./CheckInResult";

const READER_ID = "takda-qr-reader";

/*
 * Front-desk scanner (PRD QR-6). Uses the phone camera through html5-qrcode,
 * so no hardware is needed. The camera needs a secure page: https, or
 * localhost on the same machine. A typed-code form is always available for a
 * damaged QR, a denied camera or a venue without one.
 */
export default function Scanner() {
  const [scanning, setScanning] = useState(true);
  const [outcome, setOutcome] = useState<CheckInOutcome | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlingRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const submitRef = useRef<(raw: string) => void>(() => {});

  const submit = useCallback(async (raw: string) => {
    if (handlingRef.current) return;
    handlingRef.current = true;
    setScanning(false);
    const code = extractBookingCode(raw);
    if (!code) {
      setOutcome({ kind: "error", message: "That isn't a Takda booking code." });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      setOutcome(await readCheckInResponse(res));
    } catch {
      setOutcome({ kind: "error", message: "Couldn't reach the server. Check your connection." });
    }
    setBusy(false);
  }, []);
  useEffect(() => {
    submitRef.current = (raw) => void submit(raw);
  }, [submit]);

  // The camera runs only while there is no result on screen.
  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        scanner = new Html5Qrcode(READER_ID);
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (text) => submitRef.current(text),
          () => {}
        );
        if (cancelled) {
          await scanner.stop().catch(() => {});
          scanner.clear();
        } else {
          setCameraError(null);
        }
      } catch (e) {
        if (cancelled) return;
        const name = e instanceof Error ? e.name : "";
        setCameraError(
          name === "NotAllowedError" || String(e).includes("Permission")
            ? "Camera access was blocked. Allow it in your browser settings, or type the code below."
            : "The camera couldn't start. It needs https (or localhost). You can type the code below instead."
        );
      }
    })();

    return () => {
      cancelled = true;
      const s = scanner;
      if (s) {
        s.stop()
          .then(() => s.clear())
          .catch(() => {});
      }
    };
  }, [scanning]);

  // A result is announced: move focus to its heading.
  useEffect(() => {
    if (outcome) headingRef.current?.focus();
  }, [outcome]);

  function scanNext() {
    handlingRef.current = false;
    setOutcome(null);
    setTyped("");
    setTypedError(null);
    setScanning(true);
  }

  function submitTyped(e: React.FormEvent) {
    e.preventDefault();
    const code = extractBookingCode(typed);
    if (!code) {
      setTypedError("Booking codes have 8 letters and numbers.");
      return;
    }
    setTypedError(null);
    void submit(code);
  }

  return (
    <div className="mx-auto max-w-md">
      {outcome ? (
        <div>
          <CheckInResultCard outcome={outcome} headingRef={headingRef} />
          <button
            type="button"
            onClick={scanNext}
            className="mt-4 h-14 w-full rounded-lg bg-ink text-lg font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Scan next
          </button>
        </div>
      ) : (
        <div>
          <div
            id={READER_ID}
            className="mx-auto min-h-64 w-full overflow-hidden rounded-2xl border border-slate-200 bg-black"
          />
          {cameraError ? (
            <p role="alert" className="mt-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
              {cameraError}
            </p>
          ) : (
            <p className="mt-3 text-center text-sm text-text-body">
              {busy ? "Checking..." : "Point the camera at the customer's QR code."}
            </p>
          )}
        </div>
      )}

      <form onSubmit={submitTyped} noValidate className="mt-8 border-t border-slate-200 pt-6">
        <label htmlFor="typed-code" className="mb-1 block text-sm font-medium">
          Or type the booking code
        </label>
        <div className="flex gap-2">
          <input
            id="typed-code"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={12}
            aria-invalid={!!typedError}
            aria-describedby={typedError ? "typed-code-error" : undefined}
            placeholder="7K3M 9QXT"
            className="h-12 min-w-0 flex-1 rounded-lg border border-input bg-white px-3 font-mono text-base uppercase focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700"
          />
          <button
            type="submit"
            disabled={busy || handlingRef.current}
            className="h-12 rounded-lg border border-input bg-white px-4 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
          >
            Check in
          </button>
        </div>
        {typedError && (
          <p id="typed-code-error" role="alert" className="mt-1 text-sm text-red-800">
            {typedError}
          </p>
        )}
      </form>
    </div>
  );
}
