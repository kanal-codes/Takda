"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Wordmark from "@/components/site/Wordmark";
import {
  BackIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  MenuIcon,
  NavGlyph,
  PlusIcon,
  PublicIcon,
  SidebarIcon,
} from "./navIcons";
import { QuickAddDialog, type QuickAddProps } from "./QuickAdd";
import SignOutButton from "./SignOutButton";
import type { NavItem, NavKey } from "./shellTypes";
import VenueSwitcher, { type SwitcherVenue } from "./VenueSwitcher";

/* ---- Sidebar collapsed state, remembered in localStorage ---- */
const STORE = "takda.sidebar";
type SidebarState = "collapsed" | "expanded";
let override: SidebarState | null = null;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function getSnapshot(): SidebarState {
  if (override) return override;
  let v: string | null = null;
  try {
    v = localStorage.getItem(STORE);
  } catch {
    /* storage blocked: fall through to the width default */
  }
  if (v === "collapsed" || v === "expanded") return v;
  return window.innerWidth < 1024 ? "collapsed" : "expanded"; // tablets start collapsed
}
const getServerSnapshot = (): SidebarState => "expanded";

function setSidebar(next: SidebarState) {
  override = next;
  try {
    localStorage.setItem(STORE, next);
  } catch {
    /* kept in memory for this visit */
  }
  listeners.forEach((l) => l());
}

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';

export interface ShellFrameProps {
  title: string;
  backHref: string | null;
  homeHref: string;
  venue: { name: string; slug: string };
  others: SwitcherVenue[];
  newVenueHref: string | null;
  email: string;
  active: NavKey;
  items: NavItem[];
  publicHref: string;
  addBooking: QuickAddProps | null;
  children: React.ReactNode;
}

function rowClass(active: boolean, collapsed: boolean) {
  return `relative flex h-11 w-full items-center gap-3 rounded-lg text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white ${
    collapsed ? "justify-center" : "px-3"
  } ${active ? "bg-ink-raised text-white" : "text-shell-text hover:bg-ink-raised hover:text-white"}`;
}

function ActiveBar() {
  return <span aria-hidden="true" className="absolute inset-y-1 left-0 w-1 rounded-r bg-marigold" />;
}

export default function ShellFrame(props: ShellFrameProps) {
  const { active, items, venue, addBooking } = props;
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot) === "collapsed";

  // The phone menu is "open" only on the page it was opened on, so any
  // navigation closes it without an effect.
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const menuOpen = menuOpenAt === pathname;
  const [addOpen, setAddOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState<boolean | null>(null);

  const sheetRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const openMenu = useCallback(() => {
    setMenuOpenAt(pathname);
    // One history entry, so the back gesture closes the sheet instead of leaving the page.
    window.history.pushState({ takdaMenu: true }, "");
  }, [pathname]);

  const closeMenu = useCallback(() => {
    setMenuOpenAt(null);
    if (window.history.state?.takdaMenu) window.history.back();
  }, []);

  // Back gesture closes the sheet.
  useEffect(() => {
    if (!menuOpen) return;
    const onPop = () => setMenuOpenAt(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [menuOpen]);

  // Esc closes, Tab stays inside the sheet and the pill.
  useEffect(() => {
    if (!menuOpen) return;
    function onKey(e: KeyboardEvent) {
      const sheet = sheetRef.current;
      if (!sheet) return;
      if (e.key === "Escape") {
        // Let an open venue switcher take the first Esc.
        if (sheet.querySelector('[aria-haspopup][aria-expanded="true"]')) return;
        closeMenu();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = [
        ...sheet.querySelectorAll<HTMLElement>(FOCUSABLE),
        ...(pillRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []),
      ].filter((n) => n.getClientRects().length > 0);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const current = document.activeElement;
      if (e.shiftKey && (current === first || !sheet.contains(current) && !pillRef.current?.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && current === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen, closeMenu]);

  // Focus moves into the sheet on open and back to the Menu button on close.
  useEffect(() => {
    if (menuOpen) {
      sheetRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    } else if (wasOpen.current) {
      menuBtnRef.current?.focus();
    }
    wasOpen.current = menuOpen;
  }, [menuOpen]);

  // Growing past the phone layout closes the sheet.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => {
      if (mq.matches) setMenuOpenAt(null);
    };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const hasSaveBar = pathname.startsWith("/dashboard/new") || pathname.startsWith("/dashboard/settings");
  const pillBottom = hasSaveBar
    ? "calc(5.25rem + env(safe-area-inset-bottom, 0px))"
    : "max(1rem, env(safe-area-inset-bottom, 0px))";

  function startAdd() {
    if (menuOpen) closeMenu();
    setAddOpen(true);
  }

  const isActive = (item: NavItem) => item.match.includes(active);

  return (
    <div className="flex min-h-dvh bg-paper">
      {/* Desktop and tablet sidebar */}
      <aside
        aria-label="Sidebar"
        className={`sticky top-0 z-30 hidden h-dvh shrink-0 flex-col self-start bg-ink text-shell-text motion-safe:transition-[width] md:flex ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        <div className={`flex items-center pt-3 ${collapsed ? "justify-center px-2" : "justify-between pl-3 pr-2"}`}>
          {!collapsed && <Wordmark href={props.homeHref} tone="light" />}
          <button
            type="button"
            onClick={() => setSidebar(collapsed ? "expanded" : "collapsed")}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls="sidebar-nav"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-shell-text hover:bg-ink-raised hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <SidebarIcon />
          </button>
        </div>

        <div className="mt-3 px-2">
          <VenueSwitcher
            currentName={venue.name}
            others={props.others}
            newVenueHref={props.newVenueHref}
            compact={collapsed}
            placement={collapsed ? "right" : "below"}
          />
        </div>

        {addBooking && (
          <div className="mt-3 px-2">
            <button
              type="button"
              onClick={startAdd}
              aria-label={collapsed ? "Add booking" : undefined}
              title={collapsed ? "Add booking" : undefined}
              className={`flex h-11 items-center justify-center gap-2 rounded-lg bg-marigold text-sm font-semibold text-ink hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                collapsed ? "mx-auto w-11" : "w-full px-3"
              }`}
            >
              <PlusIcon />
              {!collapsed && "Add booking"}
            </button>
          </div>
        )}

        <nav id="sidebar-nav" aria-label="Dashboard" className="mt-4 flex-1 overflow-y-auto px-2">
          <ul className="space-y-1">
            {items.map((item) => {
              const itemActive = isActive(item);
              if (!item.children) {
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      aria-current={itemActive ? "page" : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      title={collapsed ? item.label : undefined}
                      className={rowClass(itemActive, collapsed)}
                    >
                      {itemActive && <ActiveBar />}
                      <NavGlyph name={item.icon} />
                      {!collapsed && item.label}
                    </Link>
                  </li>
                );
              }
              if (collapsed) {
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      aria-current={itemActive ? "page" : undefined}
                      aria-label={item.label}
                      title={item.label}
                      className={rowClass(itemActive, true)}
                    >
                      {itemActive && <ActiveBar />}
                      <NavGlyph name={item.icon} />
                    </Link>
                  </li>
                );
              }
              const open = groupOpen ?? itemActive;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`group-${item.id}`}
                    onClick={() => setGroupOpen(!open)}
                    className={rowClass(false, false)}
                  >
                    <NavGlyph name={item.icon} />
                    <span className="flex-1 text-left">{item.label}</span>
                    {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
                  </button>
                  {open && (
                    <ul id={`group-${item.id}`} className="mt-1 space-y-1">
                      {item.children.map((c) => {
                        const childActive = c.key === active;
                        return (
                          <li key={c.key}>
                            <Link
                              href={c.href}
                              aria-current={childActive ? "page" : undefined}
                              className={`relative flex h-11 items-center rounded-lg pl-11 pr-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white ${
                                childActive ? "bg-ink-raised text-white" : "text-shell-text hover:bg-ink-raised hover:text-white"
                              }`}
                            >
                              {childActive && <ActiveBar />}
                              {c.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
            <li>
              <a
                href={props.publicHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={collapsed ? "Public page (opens in a new tab)" : undefined}
                title={collapsed ? "Public page" : undefined}
                className={rowClass(false, collapsed)}
              >
                <PublicIcon />
                {!collapsed && (
                  <>
                    Public page<span className="sr-only"> (opens in a new tab)</span>
                  </>
                )}
              </a>
            </li>
          </ul>
        </nav>

        <div className="space-y-2 border-t border-ink-raised p-2">
          {!collapsed && (
            <p className="truncate px-1 text-xs text-shell-text" title={props.email}>
              {props.email}
            </p>
          )}
          <SignOutButton tone="dark" compact={collapsed} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col" inert={menuOpen}>
        {/* Phone top bar */}
        <div className="sticky top-0 z-20 flex h-14 items-center gap-1 border-b border-slate-200 bg-paper px-2 md:hidden">
          {props.backHref && (
            <Link
              href={props.backHref}
              aria-label="Back to Today"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              <BackIcon />
            </Link>
          )}
          <div className={`min-w-0 ${props.backHref ? "" : "pl-2"}`}>
            <h1 className="truncate text-base font-semibold leading-tight">{props.title}</h1>
            <p className="truncate text-xs leading-tight text-text-muted">{venue.name}</p>
          </div>
        </div>

        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-28 md:px-8 md:py-8 md:pb-10">
          <div className="mb-6 hidden md:block">
            <p className="text-sm text-text-muted">{venue.name}</p>
            <h1 className="text-2xl font-semibold tracking-tight">{props.title}</h1>
          </div>
          {props.children}
        </main>
      </div>

      {/* Phone menu sheet */}
      {menuOpen && (
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-ink px-4 pb-32 pt-3 text-shell-text md:hidden"
        >
          <Wordmark href={props.homeHref} tone="light" />
          <div className="mt-3">
            <VenueSwitcher
              currentName={venue.name}
              others={props.others}
              newVenueHref={props.newVenueHref}
              placement="inline"
            />
          </div>
          <nav aria-label="Dashboard" className="mt-4">
            <ul className="space-y-1">
              {items.map((item) => {
                const itemActive = isActive(item);
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => setMenuOpenAt(null)}
                      aria-current={itemActive && !item.children ? "page" : undefined}
                      className={`${rowClass(itemActive && !item.children, false)} h-12 text-base`}
                    >
                      {itemActive && !item.children && <ActiveBar />}
                      <NavGlyph name={item.icon} />
                      <span className="flex-1">{item.label}</span>
                      {!item.children && <ChevronRightIcon />}
                    </Link>
                    {item.children && (
                      <ul className="mt-1 space-y-1">
                        {item.children.map((c) => {
                          const childActive = c.key === active;
                          return (
                            <li key={c.key}>
                              <Link
                                href={c.href}
                                onClick={() => setMenuOpenAt(null)}
                                aria-current={childActive ? "page" : undefined}
                                className={`relative flex h-12 items-center justify-between rounded-lg pl-11 pr-3 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white ${
                                  childActive ? "bg-ink-raised text-white" : "text-shell-text hover:bg-ink-raised hover:text-white"
                                }`}
                              >
                                {childActive && <ActiveBar />}
                                {c.label}
                                <ChevronRightIcon />
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
              <li>
                <a
                  href={props.publicHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${rowClass(false, false)} h-12 text-base`}
                >
                  <PublicIcon />
                  <span className="flex-1">
                    Public page<span className="sr-only"> (opens in a new tab)</span>
                  </span>
                  <ChevronRightIcon />
                </a>
              </li>
            </ul>
          </nav>
          <div className="mt-6 space-y-2 border-t border-ink-raised pt-4">
            <p className="truncate text-sm text-shell-text">{props.email}</p>
            <SignOutButton tone="dark" />
          </div>
        </div>
      )}

      {/* Phone pill: Add booking | Menu */}
      <div
        ref={pillRef}
        style={{ bottom: pillBottom }}
        className="fixed left-1/2 z-50 flex -translate-x-1/2 overflow-hidden rounded-full bg-ink shadow-lg ring-1 ring-black/10 md:hidden"
      >
        {addBooking && (
          <button
            type="button"
            onClick={startAdd}
            className="flex h-12 items-center gap-2 bg-marigold pl-5 pr-4 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-ink"
          >
            <PlusIcon />
            Add booking
          </button>
        )}
        <button
          ref={menuBtnRef}
          type="button"
          onClick={() => (menuOpen ? closeMenu() : openMenu())}
          aria-expanded={menuOpen}
          aria-haspopup="dialog"
          className="flex h-12 items-center gap-2 px-5 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
        >
          {menuOpen ? <CloseIcon /> : <MenuIcon />}
          {menuOpen ? "Close" : "Menu"}
        </button>
      </div>

      {addOpen && addBooking && <QuickAddDialog {...addBooking} onClose={() => setAddOpen(false)} />}
    </div>
  );
}
