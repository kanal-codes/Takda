import type { Metadata } from "next";
import LoginForm from "@/components/dashboard/LoginForm";
import AuthCard from "@/components/site/AuthCard";
import PublicHeader from "@/components/site/PublicHeader";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  // Only same-site paths we know: the dashboard, or a check-in page the staff member was scanning.
  const safe = (p: string) => !p.includes("//") && !p.includes("\\") && !p.includes("..");
  const target =
    typeof next === "string" && safe(next) && (next.startsWith("/dashboard") || next.startsWith("/checkin/"))
      ? next
      : "/dashboard";
  return (
    <>
      <PublicHeader hideSignIn />
      <AuthCard title="Sign in" subtitle="For venue owners and staff.">
        {error === "link" && (
          <p role="alert" className="mt-4 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
            That link has expired or was already used. Sign in, or use &ldquo;Forgot password?&rdquo; to get a new link.
          </p>
        )}
        <LoginForm next={target} />
      </AuthCard>
    </>
  );
}
