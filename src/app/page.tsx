import type { Metadata } from "next";
import Link from "next/link";
import CalendarMock from "@/components/site/CalendarMock";
import PublicHeader from "@/components/site/PublicHeader";
import { CONTACT_EMAIL, DEMO_SLUG, ownerCta } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "Takda: Sakto ang oras" },
  description:
    "One calendar for online and phone bookings at courts, clinics, salons and halls. No double bookings, no hardware, free to run.",
};

const STEPS = [
  { title: "Set up from a template", body: "Pick court, clinic, salon, hall or study room. Change anything, and see the customer calendar as you go." },
  { title: "Share your link or QR", body: "Put one link on your Facebook page, or print the QR on a poster. Customers see what is free and book in under a minute." },
  { title: "Bookings fill the calendar", body: "Online bookings and the ones your staff take by phone land on the same calendar, so nobody is double-booked." },
];

const WHY = [
  { title: "Several courts, chairs or rooms", body: "Each has its own hours, with turnover time between bookings." },
  { title: "Phone and walk-in bookings too", body: "Staff add them in seconds, so the calendar always matches the real day." },
  { title: "QR check-in", body: "Scan a customer's QR code with a phone camera. No scanner to buy." },
  { title: "Free to run", body: "No hardware and no subscription to start. It runs on free-tier services." },
];

const TEMPLATES = ["Court", "Clinic", "Salon", "Hall", "Study room"];

export default function Home() {
  const cta = ownerCta();
  return (
    <>
      <PublicHeader cta={cta} />
      <main id="main" className="flex-1">
        <section className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-10 sm:py-14 lg:grid-cols-2 lg:items-center lg:gap-12">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
              <span className="underline decoration-marigold decoration-4 underline-offset-8">Sakto</span> ang oras, every booking.
            </h1>
            <p className="mt-5 max-w-prose text-lg text-text-body">
              Takda gives courts, clinics, salons and halls one calendar for online and phone bookings, so no slot is
              ever booked twice.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href={cta.href}
                className="flex h-12 items-center rounded-lg bg-ink px-6 text-base font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {cta.label}
              </a>
              {DEMO_SLUG && (
                <Link
                  href={`/v/${DEMO_SLUG}`}
                  className="flex h-12 items-center rounded-lg px-3 text-base font-medium text-text-body underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  See a live demo
                </Link>
              )}
            </div>
          </div>
          <CalendarMock />
        </section>

        <section aria-labelledby="how" className="border-t border-slate-200">
          <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:py-14">
            <h2 id="how" className="text-2xl font-semibold tracking-tight">
              How it works
            </h2>
            <ol className="mt-6 grid gap-4 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white"
                  >
                    {i + 1}
                  </span>
                  <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1 text-text-body">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="why" className="border-t border-slate-200">
          <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:py-14">
            <h2 id="why" className="text-2xl font-semibold tracking-tight">
              Why Takda
            </h2>
            <ul className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {WHY.map((w) => (
                <li key={w.title} className="border-l-4 border-marigold pl-4">
                  <h3 className="text-lg font-semibold">{w.title}</h3>
                  <p className="mt-1 text-text-body">{w.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="templates" className="border-t border-slate-200">
          <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:py-14">
            <h2 id="templates" className="text-2xl font-semibold tracking-tight">
              Starts from a template
            </h2>
            <p className="mt-1 text-text-body">Everything is pre-filled and everything can be changed.</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {TEMPLATES.map((t) => (
                <li key={t} className="rounded-full border border-input bg-white px-4 py-2 text-sm font-medium">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 px-4 py-3 text-sm text-text-body">
          <p>Takda. Sakto ang oras.</p>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-2">
            <Link href="/privacy" className="flex h-11 items-center rounded-lg px-2 underline focus-visible:outline-2 focus-visible:outline-blue-700">
              Privacy
            </Link>
            {CONTACT_EMAIL && (
              <a href={`mailto:${CONTACT_EMAIL}`} className="flex h-11 items-center rounded-lg px-2 underline focus-visible:outline-2 focus-visible:outline-blue-700">
                {CONTACT_EMAIL}
              </a>
            )}
          </nav>
        </div>
      </footer>
    </>
  );
}
