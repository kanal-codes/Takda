import type { Metadata } from "next";
import ForgotPasswordForm from "@/components/dashboard/ForgotPasswordForm";
import AuthCard from "@/components/site/AuthCard";
import PublicHeader from "@/components/site/PublicHeader";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <>
      <PublicHeader />
      <AuthCard title="Forgot your password?" subtitle="Enter your email and we'll send a link to choose a new one.">
        <ForgotPasswordForm />
      </AuthCard>
    </>
  );
}
