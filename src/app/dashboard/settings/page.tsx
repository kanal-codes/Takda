import type { Metadata } from "next";
import { connection } from "next/server";
import ConfigForm from "@/components/dashboard/ConfigForm";
import OwnersOnly from "@/components/dashboard/OwnersOnly";
import Shell from "@/components/dashboard/Shell";
import { loadDashboard } from "@/lib/dashboard/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadVenueConfig } from "@/lib/venue/save";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage({ searchParams }: PageProps<"/dashboard/settings">) {
  await connection();
  const sp = await searchParams;
  const ctx = await loadDashboard(typeof sp.b === "string" ? sp.b : undefined);
  if (!ctx.current) return <OwnersOnly />;
  const current = ctx.current;

  const config = current.role === "owner" ? await loadVenueConfig(createAdminClient(), current.id) : null;

  return (
    <Shell ctx={{ ...ctx, current }} active="settings">
      {config ? (
        <>
          <h2 className="mb-6 text-xl font-semibold">Settings</h2>
          <ConfigForm key={current.id} mode="edit" initial={config} />
        </>
      ) : (
        <OwnersOnly />
      )}
    </Shell>
  );
}
