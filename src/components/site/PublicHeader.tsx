import Link from "next/link";
import Wordmark from "./Wordmark";

/**
 * Header shared by the landing page, auth pages, privacy notice and 404.
 * Wordmark on the left, a quiet "Sign in" link, and optionally the one
 * primary button (`cta`, landing page only; hidden on phones, where the
 * hero carries the same button). Pass `hideSignIn` on the sign-in page.
 * The venue pages keep their own venue-branded headers.
 */
export default function PublicHeader({
  hideSignIn = false,
  cta,
}: {
  hideSignIn?: boolean;
  cta?: { href: string; label: string };
}) {
  return (
    <header className="border-b border-slate-200">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 py-2">
        <Wordmark />
        <div className="flex items-center gap-1">
          {!hideSignIn && (
            <Link
              href="/login"
              className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-text-body hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Sign in
            </Link>
          )}
          {cta && (
            <a
              href={cta.href}
              className="hidden h-11 items-center rounded-lg bg-ink px-4 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:flex"
            >
              {cta.label}
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
