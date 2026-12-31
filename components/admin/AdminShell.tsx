"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, CalendarRange, ClipboardList, Settings, Smartphone } from "lucide-react";
import { BallMark } from "@/components/ball/BallMark";
import { useHydrated, useStore } from "@/lib/store";
import { Skeleton } from "./Chips";
import { useSettingsDraft } from "./draft";
import { ToastProvider } from "./Toast";

const TABS = [
  { href: "/admin", label: "Today", icon: CalendarDays },
  { href: "/admin/bookings", label: "Bookings", icon: ClipboardList },
  { href: "/admin/schedule", label: "Schedule", icon: CalendarRange },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

/*
 * Admin-only rules. The focus ring is court blue on the light surfaces (optic on white is hard to see),
 * the block that opened a sheet stays ringed, and on phones toasts move to the top while a sheet is
 * open so Undo never covers the sheet's own buttons.
 * Same whenever a save bar or block panel holds the bottom edge.
 */
const CSS = `
main[data-admin] :focus-visible { outline-color: var(--color-court); }
main[data-admin] [data-sheet-source] { outline: 3px solid var(--color-optic-deep); outline-offset: 2px; }
main[data-admin] tr:has([data-sheet-source]) { background: color-mix(in srgb, var(--color-optic) 35%, white); }
main[data-admin]:focus { outline: none; }
body:has([data-bottom-bar]) [aria-live="polite"]:has(.ui-toast) { top: calc(0.75rem + env(safe-area-inset-top)); bottom: auto; }
@media (max-width: 767px) {
  body:has([data-admin-sheet]) [aria-live="polite"]:has(.ui-toast) { top: calc(0.75rem + env(safe-area-inset-top)); bottom: auto; }
}
`;

export function AdminShell({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const pathname = usePathname();

  // Live sync: another tab wrote to localStorage, so pull the new state in.
  useEffect(() => {
    const key = useStore.persist.getOptions().name;
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) void useStore.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const activeIndex = TABS.findIndex(({ href }) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href)));

  return (
    <ToastProvider gap="5.25rem">
      <style>{CSS}</style>
      <a
        href="#main"
        className="sr-only rounded-full bg-ink px-4 font-semibold text-paper focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[var(--z-toast)] focus:flex focus:min-h-11 focus:items-center md:focus:left-[88px]"
      >
        Skip to content
      </a>
      <nav
        aria-label="Admin"
        className="fixed inset-x-0 bottom-0 z-[var(--z-nav)] flex items-stretch bg-ink pb-[env(safe-area-inset-bottom)] text-paper md:inset-y-0 md:right-auto md:w-[76px] md:flex-col md:items-center md:py-4 md:pb-4"
      >
        <BallMark className="hidden size-10 md:mb-5 md:block" />
        <NavTabs active={activeIndex} />
        {/* POC view switch: jump to what players see. No login in the MVP; Supabase Auth gates this later. */}
        <Link
          href="/"
          className="flex min-h-16 w-16 flex-col items-center justify-center gap-0.5 border-l border-white/10 text-[11px] font-semibold text-optic transition-colors hover:text-paper md:mt-auto md:min-h-0 md:w-full md:border-l-0 md:border-t md:pt-4 md:pb-3"
        >
          <Smartphone size={20} aria-hidden />
          Client view
        </Link>
      </nav>

      <main id="main" data-admin tabIndex={-1} className="min-h-dvh px-4 pb-28 pt-[max(0.5rem,env(safe-area-inset-top))] md:ml-[76px] md:px-8 md:pb-12">
        <div className="mx-auto max-w-5xl">
          {hydrated ? children : (
            <div className="space-y-4 pt-16">
              <Skeleton className="h-14" />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
              </div>
              <Skeleton className="h-96" />
            </div>
          )}
        </div>
      </main>
    </ToastProvider>
  );
}

interface Marker {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** moving toward the end of the bar (right, or down) */
  forward: boolean;
  moving: boolean;
}

/** One marker shared by all tabs. The edge facing the destination arrives first. */
function NavTabs({ active }: { active: number }) {
  const box = useRef<HTMLDivElement>(null);
  const unsaved = useSettingsDraft().dirty;
  const prev = useRef(active);
  const [m, setM] = useState<Marker | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const forward = active > prev.current;
    const moving = active !== prev.current;
    prev.current = active;
    const measure = (animate: boolean) => {
      const tab = el.querySelectorAll<HTMLElement>("a")[active];
      if (!tab) return setM(null);
      const wide = window.matchMedia("(min-width: 768px)").matches;
      const left = wide ? 0 : tab.offsetLeft + tab.offsetWidth / 2 - 16;
      const top = wide ? tab.offsetTop + tab.offsetHeight / 2 - 16 : 0;
      setM({
        left,
        right: el.offsetWidth - left - (wide ? 3 : 32),
        top,
        bottom: el.offsetHeight - top - (wide ? 32 : 3),
        forward,
        moving: animate,
      });
    };
    measure(moving);
    let first = true;
    const ro = new ResizeObserver(() => {
      // the observer fires once on observe: that one must not cancel the glide
      if (first) first = false;
      else measure(false);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);

  const lead = "150ms";
  const trail = "260ms";
  const style: CSSProperties | undefined = m
    ? {
        left: m.left,
        right: m.right,
        top: m.top,
        bottom: m.bottom,
        transitionProperty: m.moving ? "left, right, top, bottom" : "none",
        transitionDuration: m.forward ? `${trail}, ${lead}, ${trail}, ${lead}` : `${lead}, ${trail}, ${lead}, ${trail}`,
      }
    : undefined;

  return (
    <div ref={box} className="relative flex flex-1 md:w-full md:flex-none md:flex-col">
      {m && <span aria-hidden data-marker className="pointer-events-none absolute rounded-b-full bg-optic ease-[var(--ease-out-quint)] md:rounded-b-none md:rounded-r-full" style={style} />}
      {TABS.map(({ href, label, icon: Icon }, i) => (
        <Link
          key={href}
          href={href}
          aria-current={i === active ? "page" : undefined}
          className={`relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors duration-150 md:min-h-0 md:w-full md:flex-none md:py-3 ${
            i === active ? "text-optic" : "text-paper/65 hover:text-paper"
          }`}
        >
          <Icon size={22} aria-hidden />
          {label}
          {unsaved && href === "/admin/settings" && (
            <>
              <span aria-hidden data-unsaved className="absolute left-1/2 top-2.5 ml-2 size-2 rounded-full bg-optic ring-2 ring-ink md:top-2" />
              <span className="sr-only">, unsaved changes</span>
            </>
          )}
        </Link>
      ))}
    </div>
  );
}
