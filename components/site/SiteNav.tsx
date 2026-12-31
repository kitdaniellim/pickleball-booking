"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Box, CalendarCheck, LayoutDashboard, type LucideIcon } from "lucide-react";
import { brand } from "@/lib/brand";
import { BallMark } from "@/components/ball/BallMark";

interface Item {
  href: string;
  label: string;
  /** what fits under the icon on a phone */
  short: string;
  Icon: LucideIcon;
}

const links: Item[] = [
  { href: "/court", label: "Court", short: "Court", Icon: Box },
  { href: "/my-bookings", label: "My bookings", short: "Bookings", Icon: CalendarCheck },
  // POC view switch to the owner's side. No login in the MVP; Supabase Auth gates this later.
  { href: "/admin", label: "Admin view", short: "Admin", Icon: LayoutDashboard },
];

/** Floating pill nav. Icon over a short label on phones, icon beside the full label from 640px. */
export function SiteNav({ className = "" }: { className?: string }) {
  const pathname = usePathname();
  return (
    <header className={`pointer-events-none fixed inset-x-0 top-0 z-[var(--z-nav)] px-3 sm:px-4 ${className} pt-[max(0.75rem,env(safe-area-inset-top))]`}>
      <a
        href="#main"
        className="pointer-events-auto absolute left-3 top-3 z-10 -translate-y-24 rounded-full bg-optic px-5 py-3 font-semibold text-ink focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <nav
        aria-label="Main"
        className="pointer-events-auto mx-auto flex h-[3.75rem] max-w-6xl items-center gap-0.5 rounded-full bg-ink/95 pl-3 pr-2 text-paper shadow-[0_10px_30px_-12px_rgba(12,26,43,0.7)] ring-1 ring-white/10 sm:gap-1 sm:pl-4"
      >
        <Link href="/" className="mr-auto flex min-h-11 min-w-8 flex-1 items-center pr-1 sm:pr-2" aria-label={`${brand.name} home`}>
          {/* one line tall and allowed to wrap: when the name doesn't fit it drops out of sight, whatever the text size */}
          <span className="flex h-8 flex-wrap items-center gap-x-2 overflow-hidden">
            <BallMark className="size-8 shrink-0" />
            <span className="h-8 whitespace-nowrap font-display text-lg font-bold uppercase leading-8 tracking-wide sm:text-xl">{brand.name}</span>
          </span>
        </Link>
        {links.map(({ href, label, short, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          const admin = href === "/admin";
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={`flex h-12 min-w-11 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-[11px] font-medium leading-none transition-colors duration-200 sm:h-11 sm:flex-row sm:gap-2 sm:rounded-full sm:px-3 sm:text-[15px] ${
                active ? "bg-white/12 text-paper" : admin ? "text-optic hover:bg-optic/10" : "text-paper/80 hover:bg-white/8 hover:text-paper"
              }`}
            >
              <Icon className="size-[19px] sm:size-[18px]" aria-hidden />
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </Link>
          );
        })}
        <Link
          href="/book"
          className="ml-1 flex min-h-11 shrink-0 items-center rounded-full bg-optic px-[14px] text-[15px] font-semibold text-ink transition-[background-color,transform] duration-200 hover:bg-optic-deep active:scale-[0.96] sm:px-5"
        >
          Book
        </Link>
      </nav>
    </header>
  );
}
