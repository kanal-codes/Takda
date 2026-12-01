"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function PrintNow({ backHref }: { backHref: string }) {
  useEffect(() => {
    const id = setTimeout(() => window.print(), 300);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="mb-4 flex gap-3 print:hidden">
      <button type="button" onClick={() => window.print()} className="h-11 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white">
        Print
      </button>
      <Link href={backHref} className="flex h-11 items-center rounded-lg border border-slate-400 px-4 text-sm font-medium">
        Back
      </Link>
    </div>
  );
}
