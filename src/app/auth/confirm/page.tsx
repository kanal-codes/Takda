import type { Metadata } from "next";

export const metadata: Metadata = { title: "Continue", robots: { index: false }, referrer: "no-referrer" };

/*
 * The emailed link lands here and shows a button instead of using the token
 * on load, because mail scanners open links and would use up a one-time token.
 */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const sp = await searchParams;
  const tokenHash = typeof sp.token_hash === "string" ? sp.token_hash : "";
  const type = typeof sp.type === "string" ? sp.type : "";

  return (
    <main className="mx-auto w-full max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold">Welcome to Takda</h1>
      {tokenHash && type === "recovery" ? (
        <form method="post" action="/auth/verify" className="mt-4">
          <input type="hidden" name="token_hash" value={tokenHash} />
          <input type="hidden" name="type" value={type} />
          <p className="text-slate-700">Continue to choose your password.</p>
          <button type="submit" className="mt-5 h-12 w-full rounded-lg bg-slate-900 text-base font-medium text-white">
            Continue
          </button>
        </form>
      ) : (
        <p className="mt-3 text-slate-700">This link isn&apos;t valid. Ask the venue owner to send a new invite.</p>
      )}
    </main>
  );
}
