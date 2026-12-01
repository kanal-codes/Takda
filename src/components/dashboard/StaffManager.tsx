"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export interface MemberItem {
  userId: string;
  email: string;
  role: "owner" | "staff";
}
export interface InviteItem {
  id: string;
  email: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function StaffManager({ slug, members, invites }: { slug: string; members: MemberItem[]; invites: InviteItem[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  async function send(address: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/dashboard/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessSlug: slug, email: address }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok) {
        setMessage(
          json?.emailed
            ? { kind: "ok", text: `Invite sent to ${address.toLowerCase()}.` }
            : { kind: "warn", text: "The invite is saved but the email couldn't be sent. Try Resend again in a moment." }
        );
        setEmail("");
        router.refresh();
      } else {
        setMessage({ kind: "error", text: json?.message ?? "Something went wrong. Please try again." });
      }
    } catch {
      setMessage({ kind: "error", text: "Couldn't reach the server. Check your connection." });
    }
    setBusy(false);
  }

  function invite(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setMessage({ kind: "error", text: "That email address doesn't look right." });
    void send(email.trim());
  }

  async function revoke(kind: "member" | "invite", id: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/dashboard/staff", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessSlug: slug, kind, id }),
      });
      if (res.ok) {
        setConfirming(null);
        router.refresh();
      } else {
        const json = await res.json().catch(() => null);
        setMessage({ kind: "error", text: json?.message ?? "Something went wrong. Please try again." });
      }
    } catch {
      setMessage({ kind: "error", text: "Couldn't reach the server. Check your connection." });
    }
    setBusy(false);
  }

  const tone = { ok: "border-emerald-400 bg-emerald-50 text-emerald-950", warn: "border-amber-400 bg-amber-50 text-amber-950", error: "border-red-300 bg-red-50 text-red-900" };

  return (
    <div>
      <form onSubmit={invite} noValidate className="rounded-lg border border-slate-300 p-4">
        <h3 className="font-semibold">Invite staff</h3>
        <p className="mt-1 text-sm text-slate-700">
          Staff can see and manage bookings, add bookings for callers and print the day sheet. They can&apos;t change settings.
        </p>
        <label htmlFor="st-email" className="mt-3 mb-1 block text-sm font-medium">Their email</label>
        <div className="flex gap-2">
          <input id="st-email" type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)}
            className="h-12 min-w-0 flex-1 rounded-lg border border-slate-400 px-3 text-base" />
          <button type="submit" disabled={busy} className="h-12 rounded-lg bg-slate-900 px-4 text-base font-medium text-white disabled:opacity-60">
            Send invite
          </button>
        </div>
        {message && <p role={message.kind === "error" ? "alert" : "status"} className={`mt-3 rounded-lg border p-3 text-sm ${tone[message.kind]}`}>{message.text}</p>}
      </form>

      <h3 className="mt-8 font-semibold">People with access</h3>
      <ul className="mt-3 space-y-2">
        {members.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 p-3">
            <div>
              <p className="font-medium">{m.email}</p>
              <p className="text-sm text-slate-700">{m.role === "owner" ? "Owner" : "Staff"}</p>
            </div>
            {m.role === "staff" &&
              (confirming === m.userId ? (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setConfirming(null)} className="h-10 rounded-lg border border-slate-400 px-3 text-sm font-medium">Keep</button>
                  <button type="button" disabled={busy} onClick={() => revoke("member", m.userId)} className="h-10 rounded-lg bg-red-800 px-3 text-sm font-medium text-white disabled:opacity-60">Yes, remove</button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirming(m.userId)} className="h-10 rounded-lg border border-red-700 px-3 text-sm font-medium text-red-800">Remove access</button>
              ))}
          </li>
        ))}
      </ul>

      {invites.length > 0 && (
        <>
          <h3 className="mt-8 font-semibold">Waiting to accept</h3>
          <ul className="mt-3 space-y-2">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 p-3">
                <p className="font-medium">{i.email}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => void send(i.email)} disabled={busy} className="h-10 rounded-lg border border-slate-400 px-3 text-sm font-medium disabled:opacity-60">Resend</button>
                  <button type="button" disabled={busy} onClick={() => revoke("invite", i.id)} className="h-10 rounded-lg border border-red-700 px-3 text-sm font-medium text-red-800 disabled:opacity-60">Cancel invite</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
