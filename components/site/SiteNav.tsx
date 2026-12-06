"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, Box, LayoutDashboard } from "lucide-react";
import { brand } from "@/lib/brand";
import { BallMark } from "@/components/ball/BallMark";

const links = [
  { href: "/court", label: "Court", Icon: Box },
  { href: "/my-bookings", label: "My bookings", Icon: CalendarCheck },
];

/** Floating pill nav. Compact on phones (icons), "Book" CTA always visible. */
export function SiteNav() {
  const pathname = usePathname();
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-[var(--z-nav)] px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <nav
        aria-label="Main"
        className="pointer-events-auto mx-auto flex h-14 max-w-5xl items-center gap-1 rounded-full bg-ink/90 px-2 pl-4 text-paper shadow-[0_10px_30px_-12px_rgba(12,26,43,0.7)] ring-1 ring-white/10 backdrop-blur-md"
      >
        <Link href="/" className="mr-auto flex min-h-11 items-center gap-2 pr-2" aria-label={`${brand.name} home`}>
          <BallMark className="h-7 w-7" />
          <span className="whitespace-nowrap font-display text-lg font-bold uppercase leading-none tracking-wide sm:text-xl">{brand.name}</span>
        </Link>
        {links.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-[15px] font-medium transition-colors duration-200 ${
                active ? "bg-white/12 text-paper" : "text-paper/75 hover:bg-white/8 hover:text-paper"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          );
        })}
        {/* POC view switch: the owner's side. No login in the MVP; Supabase Auth gates this later. */}
        <Link
          href="/admin"
          aria-label="Admin view"
          className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-[15px] font-medium text-optic ring-1 ring-inset ring-optic/40 transition-colors duration-200 hover:bg-optic/10"
        >
          <LayoutDashboard className="h-[18px] w-[18px]" aria-hidden />
          <span className="hidden sm:inline">Admin view</span>
        </Link>
        <Link
          href="/book"
          className="ml-1 flex min-h-11 items-center rounded-full bg-optic px-5 text-[15px] font-semibold text-ink transition-[background-color,transform] duration-200 hover:bg-optic-deep active:scale-[0.97]"
        >
          Book
        </Link>
      </nav>
    </header>
  );
}
