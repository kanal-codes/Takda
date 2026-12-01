"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, SwitchIcon } from "./navIcons";

export interface SwitcherVenue {
  name: string;
  href: string;
}

/**
 * Venue switcher for the ink shell. Lists the other venues and, for owners,
 * "New venue". With nothing to switch to or create it is just the venue name.
 * placement: "below" (expanded sidebar), "right" (collapsed sidebar, opens
 * beside the rail) or "inline" (menu sheet, expands in the flow).
 */
export default function VenueSwitcher({
  currentName,
  others,
  newVenueHref,
  compact = false,
  placement = "below",
}: {
  currentName: string;
  others: SwitcherVenue[];
  newVenueHref: string | null;
  compact?: boolean;
  placement?: "below" | "right" | "inline";
}) {
  const pathname = usePathname();
  // Open state is tied to the page it was opened on, so navigating closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (v: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof v === "function" ? v(open) : v;
    setOpenAt(next ? pathname : null);
  };
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const interactive = others.length > 0 || newVenueHref !== null;

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onPointer(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (!interactive) {
    if (compact) {
      return (
        <div
          title={currentName}
          className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-ink-raised text-base font-semibold text-white"
        >
          <span aria-hidden="true">{currentName.slice(0, 1).toUpperCase()}</span>
          <span className="sr-only">Venue: {currentName}</span>
        </div>
      );
    }
    return <p className="truncate px-3 py-2 text-sm font-semibold text-white">{currentName}</p>;
  }

  const panelPos =
    placement === "inline"
      ? "mt-2"
      : placement === "right"
        ? "absolute left-full top-0 z-30 ml-2 w-60"
        : "absolute inset-x-0 top-full z-30 mt-1";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={compact ? `Venue: ${currentName}. Switch venue` : undefined}
        title={compact ? currentName : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-11 items-center rounded-lg bg-ink-raised text-white hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
          compact ? "mx-auto w-11 justify-center text-base font-semibold" : "w-full justify-between gap-2 px-3 text-sm font-semibold"
        }`}
      >
        {compact ? (
          <span aria-hidden="true">{currentName.slice(0, 1).toUpperCase()}</span>
        ) : (
          <>
            <span className="truncate">{currentName}</span>
            <span className="shrink-0 text-shell-text">{others.length > 0 ? <SwitchIcon /> : <ChevronDownIcon />}</span>
          </>
        )}
      </button>
      {open && (
        <ul className={`${panelPos} rounded-lg border border-input bg-ink p-1 shadow-lg`}>
          <li className="px-3 py-2 text-xs text-shell-text">Current: {currentName}</li>
          {others.map((v) => (
            <li key={v.href}>
              <Link href={v.href} className="flex h-11 items-center rounded-md px-3 text-sm text-white hover:bg-ink-raised focus-visible:outline-2 focus-visible:outline-white">
                {v.name}
              </Link>
            </li>
          ))}
          {newVenueHref && (
            <li className={others.length > 0 ? "mt-1 border-t border-ink-raised pt-1" : ""}>
              <Link href={newVenueHref} className="flex h-11 items-center rounded-md px-3 text-sm font-medium text-white hover:bg-ink-raised focus-visible:outline-2 focus-visible:outline-white">
                New venue
              </Link>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
