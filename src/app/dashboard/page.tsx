import { redirect } from "next/navigation";

export default async function DashboardHome({ searchParams }: PageProps<"/dashboard">) {
  const { b } = await searchParams;
  redirect(typeof b === "string" ? `/dashboard/day?b=${encodeURIComponent(b)}` : "/dashboard/day");
}
