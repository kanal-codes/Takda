import type { Metadata } from "next";
import LoginForm from "@/components/dashboard/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const target = typeof next === "string" && next.startsWith("/dashboard") ? next : "/dashboard";
  return (
    <main className="mx-auto w-full max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-1 text-sm text-slate-700">For venue owners and staff.</p>
      {error === "link" && (
        <p role="alert" className="mt-4 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
          That link has expired or was already used. Sign in, or ask the venue owner to send a new invite.
        </p>
      )}
      <LoginForm next={target} />
    </main>
  );
}
