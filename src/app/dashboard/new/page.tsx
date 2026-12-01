import type { Metadata } from "next";
import { connection } from "next/server";
import ConfigForm from "@/components/dashboard/ConfigForm";
import OwnersOnly from "@/components/dashboard/OwnersOnly";
import Shell from "@/components/dashboard/Shell";
import SignOutButton from "@/components/dashboard/SignOutButton";
import { loadDashboard } from "@/lib/dashboard/context";
import { draftFromTemplate } from "@/lib/venue/templates";

export const metadata: Metadata = { title: "New venue", robots: { index: false } };

export default async function NewVenuePage({ searchParams }: PageProps<"/dashboard/new">) {
  await connection();
  const sp = await searchParams;
  const ctx = await loadDashboard(typeof sp.b === "string" ? sp.b : undefined);

  const form = !ctx.canCreateVenue ? (
    <OwnersOnly
      title="Venue owners only"
      message="Only approved venue owners can create a venue. If you run a venue and want to use Takda, contact us to get set up. If you were invited as staff, ask the owner to add you instead."
    />
  ) : (
    <>
      <h2 className="text-xl font-semibold">Set up a venue</h2>
      <p className="mt-1 mb-6 text-sm text-slate-700">About 5 minutes. Everything can be changed later in Settings.</p>
      <ConfigForm mode="create" initial={draftFromTemplate("blank")} />
    </>
  );

  if (ctx.current) {
    return <Shell ctx={{ ...ctx, current: ctx.current }} active="new">{form}</Shell>;
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-4 sm:py-6 md:px-8">
      <header className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs text-slate-600">Takda dashboard</p>
          <p className="text-sm text-slate-700">{ctx.email}</p>
        </div>
        <SignOutButton />
      </header>
      <div className="mt-6">{form}</div>
    </div>
  );
}
