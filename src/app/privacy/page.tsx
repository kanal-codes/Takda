import type { Metadata } from "next";
import PublicHeader from "@/components/site/PublicHeader";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold">Privacy notice</h1>
      <p className="mt-3 text-slate-700">
        Takda is a student project. This page explains what it keeps when you book.
      </p>

      <h2 className="mt-6 text-lg font-semibold">What we collect</h2>
      <p className="mt-2 text-slate-700">
        Your name, your email address and, if you choose to give it, your phone number. We also keep
        the time you booked and a booking code.
      </p>

      <h2 className="mt-6 text-lg font-semibold">Why</h2>
      <p className="mt-2 text-slate-700">
        Only to manage your booking: to hold your time, to send you a confirmation and to let the
        venue contact you about it. We do not sell or share your details for advertising.
      </p>

      <h2 className="mt-6 text-lg font-semibold">How long we keep it</h2>
      <ul className="mt-2 list-disc space-y-1 pl-6 text-slate-700">
        <li>Booking records: 12 months after the booking, then your name, email and phone are removed.</li>
        <li>Email delivery logs: 90 days.</li>
        <li>Anti-abuse counters: 1 day.</li>
      </ul>

      <h2 className="mt-6 text-lg font-semibold">Your rights</h2>
      <p className="mt-2 text-slate-700">
        You can ask the venue to delete your booking details at any time. Requests are handled within
        7 days. This project follows the Philippine Data Privacy Act of 2012 (RA 10173) in spirit and
        is not a registered personal information controller.
      </p>
      </main>
    </>
  );
}
