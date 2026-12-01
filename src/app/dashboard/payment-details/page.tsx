import type { Metadata } from "next";
import { connection } from "next/server";
import OwnersOnly from "@/components/dashboard/OwnersOnly";
import PaymentDetailsForm from "@/components/dashboard/PaymentDetailsForm";
import Shell from "@/components/dashboard/Shell";
import { loadDashboard } from "@/lib/dashboard/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { readPaymentDetails } from "@/lib/venue/payment";

export const metadata: Metadata = { title: "Payment details", robots: { index: false } };

export default async function PaymentDetailsPage({ searchParams }: PageProps<"/dashboard/payment-details">) {
  await connection();
  const sp = await searchParams;
  const ctx = await loadDashboard(typeof sp.b === "string" ? sp.b : undefined);
  if (!ctx.current) return <OwnersOnly />;
  const current = ctx.current;

  if (current.role !== "owner") {
    return (
      <Shell ctx={{ ...ctx, current }} active="payment">
        <OwnersOnly />
      </Shell>
    );
  }

  const { data } = await createAdminClient()
    .from("businesses")
    .select("payment_methods,payment_notes")
    .eq("id", current.id)
    .single();

  return (
    <Shell ctx={{ ...ctx, current }} active="payment">
      <PaymentDetailsForm
        key={current.id}
        slug={current.slug}
        initial={readPaymentDetails(data?.payment_methods, data?.payment_notes)}
      />
    </Shell>
  );
}
