import PublicHeader from "@/components/site/PublicHeader";

export default function VenueNotFound() {
  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto w-full max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold">We couldn&apos;t find that venue</h1>
        <p className="mt-2 text-text-body">Check the link you were given and try again.</p>
      </main>
    </>
  );
}
