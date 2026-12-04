import type { Metadata } from "next";
import ManageBooking from "@/components/venue/ManageBooking";

export const metadata: Metadata = {
  title: "Your booking",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ManagePage({ params }: PageProps<"/manage/[code]">) {
  const { code } = await params;
  return (
    <main id="main" className="mx-auto w-full max-w-lg px-4 py-8">
      <ManageBooking code={code} />
    </main>
  );
}
