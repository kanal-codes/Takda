import PublicHeader from "@/components/site/PublicHeader";

export default function NotFound() {
  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto w-full max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold">We couldn&apos;t find that page</h1>
        <p className="mt-2 text-text-body">The link may be old or mistyped. Check it and try again.</p>
      </main>
    </>
  );
}
