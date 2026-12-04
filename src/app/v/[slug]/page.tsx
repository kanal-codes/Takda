import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import BookingFlow from "@/components/venue/BookingFlow";
import RecoverForm from "@/components/venue/RecoverForm";
import { utcToLocalDate } from "@/lib/availability/tz";
import { dateKey } from "@/lib/calendar/format";
import {
  getActiveResources,
  getActiveServices,
  getBusinessBySlug,
} from "@/lib/booking/schedule";
import { createAdminClient } from "@/lib/supabase/admin";

export async function generateMetadata({ params }: PageProps<"/v/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const business = await getBusinessBySlug(createAdminClient(), slug);
  return { title: business ? `Book at ${business.name}` : "Venue not found" };
}

export default async function VenuePage({ params }: PageProps<"/v/[slug]">) {
  await connection();
  const { slug } = await params;
  const admin = createAdminClient();

  const business = await getBusinessBySlug(admin, slug);
  if (!business) notFound();

  const { data: details } = await admin
    .from("businesses")
    .select("category,description,address")
    .eq("id", business.id)
    .single();

  const [resources, services] = await Promise.all([
    getActiveResources(admin, business.id),
    getActiveServices(admin, business.id),
  ]);

  const todayKey = dateKey(utcToLocalDate(new Date(), business.timezone));

  return (
    <main id="main" className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold sm:text-3xl">{business.name}</h1>
        {details?.description && <p className="mt-2 max-w-2xl text-slate-700">{details.description}</p>}
        {details?.address && (
          <p className="mt-2 text-sm text-slate-700">
            {details.address}
            <span aria-hidden="true"> · </span>
            <a
              className="inline-flex min-h-11 items-center font-medium underline"
              target="_blank"
              rel="noopener noreferrer"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${business.name}, ${details.address}`)}`}
            >
              Get directions<span className="sr-only"> to {business.name} (opens in a new tab)</span>
            </a>
          </p>
        )}
      </header>

      {resources.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-slate-700">
          This venue isn&apos;t taking online bookings yet.
        </p>
      ) : (
        <BookingFlow
          venue={{
            slug: business.slug,
            name: business.name,
            category: details?.category ?? null,
            description: details?.description ?? null,
            address: details?.address ?? null,
            timezone: business.timezone,
            slotMinutes: business.slot_minutes,
            minDurationMinutes: business.min_duration_minutes,
            maxDurationMinutes: business.max_duration_minutes,
            maxAdvanceDays: business.max_advance_days,
          }}
          resources={resources.map((r) => ({ id: r.id, name: r.name }))}
          services={services.map((s) => ({
            id: s.id,
            name: s.name,
            durationMinutes: s.duration_minutes,
            pricePhp: s.price_php === null ? null : Number(s.price_php),
          }))}
          todayKey={todayKey}
        />
      )}

      {resources.length > 0 && <RecoverForm slug={business.slug} />}
    </main>
  );
}
