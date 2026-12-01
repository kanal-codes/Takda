import Link from "next/link";

/**
 * The Takda wordmark with its marigold dot. The dot is decoration only.
 * Use tone="light" on the dark dashboard shell.
 */
export default function Wordmark({
  href = "/",
  tone = "dark",
}: {
  href?: string;
  tone?: "dark" | "light";
}) {
  return (
    <Link
      href={href}
      className={`flex h-11 items-center gap-1.5 rounded-lg text-xl font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 ${
        tone === "light" ? "text-white focus-visible:outline-white" : "text-ink focus-visible:outline-blue-700"
      }`}
    >
      Takda
      <span aria-hidden="true" className="mt-1 h-2 w-2 rounded-full bg-marigold" />
    </Link>
  );
}
