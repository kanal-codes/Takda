import type { Metadata } from "next";
import SetPasswordForm from "@/components/dashboard/SetPasswordForm";

export const metadata: Metadata = { title: "Choose a password", robots: { index: false } };

export default function SetPasswordPage() {
  return (
    <main className="mx-auto w-full max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold">Choose a password</h1>
      <p className="mt-1 text-sm text-slate-700">You&apos;ll use it with your email to sign in.</p>
      <SetPasswordForm />
    </main>
  );
}
