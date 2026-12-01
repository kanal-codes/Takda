import type { Metadata } from "next";
import Link from "next/link";
import AuthCard from "@/components/site/AuthCard";
import PublicHeader from "@/components/site/PublicHeader";

export const metadata: Metadata = { title: "Continue", robots: { index: false }, referrer: "no-referrer" };

/*
 * The emailed link lands here and shows a button instead of using the token
 * on load, because mail scanners open links and would use up a one-time token.
 * `for=reset` only changes the wording; the token handling is the same.
 */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const sp = await searchParams;
  const tokenHash = typeof sp.token_hash === "string" ? sp.token_hash : "";
  const type = typeof sp.type === "string" ? sp.type : "";
  const reset = sp.for === "reset";
  const valid = Boolean(tokenHash) && type === "recovery";

  return (
    <>
      <PublicHeader />
      <AuthCard title={!valid ? "This link isn't valid" : reset ? "Reset your password" : "Welcome to Takda"}>
        {valid ? (
          <form method="post" action="/auth/verify" className="mt-4">
            <input type="hidden" name="token_hash" value={tokenHash} />
            <input type="hidden" name="type" value={type} />
            <p className="text-text-body">
              {reset ? "Continue to choose a new password." : "Continue to choose your password."}
            </p>
            <button
              type="submit"
              className="mt-5 h-12 w-full rounded-lg bg-ink text-base font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Continue
            </button>
          </form>
        ) : (
          <>
            <p className="mt-3 text-text-body">
              It may have expired or already been used. Ask the venue owner to send a new invite, or request a new
              reset link.
            </p>
            <Link
              href="/forgot-password"
              className="mt-5 flex h-12 w-full items-center justify-center rounded-lg border border-input bg-white text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Forgot password?
            </Link>
          </>
        )}
      </AuthCard>
    </>
  );
}
