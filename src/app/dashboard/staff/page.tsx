import type { Metadata } from "next";
import { connection } from "next/server";
import OwnersOnly from "@/components/dashboard/OwnersOnly";
import Shell from "@/components/dashboard/Shell";
import StaffManager, { type InviteItem, type MemberItem } from "@/components/dashboard/StaffManager";
import { loadDashboard } from "@/lib/dashboard/context";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Staff", robots: { index: false } };

export default async function StaffPage({ searchParams }: PageProps<"/dashboard/staff">) {
  await connection();
  const sp = await searchParams;
  const ctx = await loadDashboard(typeof sp.b === "string" ? sp.b : undefined);
  if (!ctx.current) return <OwnersOnly />;
  const current = ctx.current;

  if (current.role !== "owner") {
    return <Shell ctx={{ ...ctx, current }} active="staff"><OwnersOnly /></Shell>;
  }

  const admin = createAdminClient();
  const [{ data: rows }, { data: inv }] = await Promise.all([
    admin.from("business_members").select("user_id,role,created_at").eq("business_id", current.id).order("created_at"),
    admin.from("staff_invites").select("id,email").eq("business_id", current.id).is("accepted_at", null).order("created_at"),
  ]);

  const members: MemberItem[] = await Promise.all(
    ((rows ?? []) as { user_id: string; role: "owner" | "staff" }[]).map(async (m) => {
      const { data } = await admin.auth.admin.getUserById(m.user_id);
      return { userId: m.user_id, email: data?.user?.email ?? "Unknown", role: m.role };
    })
  );
  members.sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === "owner" ? -1 : 1));

  return (
    <Shell ctx={{ ...ctx, current }} active="staff">
      <h2 className="mb-6 text-xl font-semibold">Staff</h2>
      <StaffManager slug={current.slug} members={members} invites={(inv ?? []) as InviteItem[]} />
    </Shell>
  );
}
