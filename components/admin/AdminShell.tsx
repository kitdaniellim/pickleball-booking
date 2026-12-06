"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { CalendarDays, CalendarRange, ClipboardList, Lock, Settings } from "lucide-react";
import { useHydrated, useStore } from "@/lib/store";
import { PinGate } from "./PinGate";
import { Skeleton } from "./Chips";
import { ToastProvider } from "./Toast";
import { setUnlocked, useLock } from "./lib";

const TABS = [
  { href: "/admin", label: "Today", icon: CalendarDays },
  { href: "/admin/bookings", label: "Bookings", icon: ClipboardList },
  { href: "/admin/schedule", label: "Schedule", icon: CalendarRange },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const lock = useLock();
  const hydrated = useHydrated();
  const pathname = usePathname();

  // Live sync: another tab wrote to localStorage, so pull the new state in.
  useEffect(() => {
    if (lock !== "open") return;
    const key = useStore.persist.getOptions().name;
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) void useStore.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [lock]);

  if (lock === "unknown") return <div className="min-h-dvh bg-ink" />;
  if (lock === "locked") return <PinGate />;

  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  return (
    <ToastProvider>
      <nav
        aria-label="Admin"
        className="fixed inset-x-0 bottom-0 z-[var(--z-nav)] flex items-stretch bg-ink pb-[env(safe-area-inset-bottom)] text-paper md:inset-y-0 md:right-auto md:w-[76px] md:flex-col md:items-center md:py-4 md:pb-4"
      >
        <span className="hidden font-display text-2xl font-bold uppercase tracking-wide text-optic md:mb-5 md:block">DY</span>
        {TABS.map(({ href, label, icon: Icon }) => {
          const on = active(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? "page" : undefined}
              className={`relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors duration-150 md:min-h-0 md:w-full md:flex-none md:py-3 ${
                on ? "text-optic" : "text-paper/65 hover:text-paper"
              }`}
            >
              <span
                aria-hidden
                className={`absolute left-1/2 top-0 h-[3px] w-8 -translate-x-1/2 rounded-b-full bg-optic transition-opacity duration-200 md:left-0 md:top-1/2 md:h-8 md:w-[3px] md:-translate-y-1/2 md:translate-x-0 md:rounded-b-none md:rounded-r-full ${on ? "opacity-100" : "opacity-0"}`}
              />
              <Icon size={22} />
              {label}
            </Link>
          );
        })}
        <button
          onClick={() => setUnlocked(false)}
          aria-label="Lock admin"
          className="flex min-h-16 w-14 cursor-pointer flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-paper/65 transition-colors hover:text-paper md:mt-auto md:min-h-0 md:w-full md:py-3"
        >
          <Lock size={20} />
          Lock
        </button>
      </nav>

      <main className="min-h-dvh px-4 pb-28 pt-[max(0.5rem,env(safe-area-inset-top))] md:ml-[76px] md:px-8 md:pb-12">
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
