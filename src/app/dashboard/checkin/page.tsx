import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Scanner from "@/components/dashboard/Scanner";
import Shell from "@/components/dashboard/Shell";
import { loadDashboard } from "@/lib/dashboard/context";

export const metadata: Metadata = { title: "Check-in", robots: { index: false } };

/* Staff scanner: owners and staff of the venue (PRD QR-6). */
export default async function CheckInScannerPage({ searchParams }: PageProps<"/dashboard/checkin">) {
  await connection();
  const sp = await searchParams;
  const ctx = await loadDashboard(typeof sp.b === "string" ? sp.b : undefined);
  if (!ctx.current) redirect("/dashboard/day");

  return (
    <Shell ctx={{ ...ctx, current: ctx.current }} active="checkin">
      <Scanner />
    </Shell>
  );
}
