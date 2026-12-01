import type { Metadata } from "next";
import SetPasswordForm from "@/components/dashboard/SetPasswordForm";
import AuthCard from "@/components/site/AuthCard";
import PublicHeader from "@/components/site/PublicHeader";

export const metadata: Metadata = { title: "Choose a password", robots: { index: false } };

export default function SetPasswordPage() {
  return (
    <>
      <PublicHeader />
      <AuthCard title="Choose a password" subtitle="You'll use it with your email to sign in.">
        <SetPasswordForm />
      </AuthCard>
    </>
  );
}
