"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { CalendarPlus, Check, Plus } from "lucide-react";
import { brand } from "@/lib/brand";
import { formatPeso, formatRange } from "@/lib/schedule";
import type { Booking } from "@/lib/types";
import { buttonClass, Button } from "@/components/ui/Button";
import { longDate } from "./dates";
import { downloadICS } from "./ics";

function CourtLines() {
  return (
    <svg aria-hidden viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full text-paper/20">
      <g fill="none" stroke="currentColor" strokeWidth="2.5">
        <rect x="24" y="24" width="352" height="152" rx="2" />
        <line x1="200" y1="24" x2="200" y2="176" strokeWidth="4" />
        <line x1="116" y1="24" x2="116" y2="176" />
        <line x1="284" y1="24" x2="284" y2="176" />
        <line x1="24" y1="100" x2="116" y2="100" />
        <line x1="284" y1="100" x2="376" y2="100" />
      </g>
    </svg>
  );
}

const HOLES: [number, number][] = [[32, 14], [20, 22], [44, 22], [14, 34], [32, 30], [50, 34], [22, 44], [42, 44], [32, 52]];

function Ball({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={className}>
      <circle cx="32" cy="32" r="30" fill="#dcf34a" stroke="#c4dc2a" strokeWidth="2" />
      {HOLES.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="3" fill="#0c1a2b" opacity="0.8" />
      ))}
    </svg>
  );
}

export function Ticket({ booking, courtName, onAnother }: { booking: Booking; courtName: string; onAnother: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-ticket]", { y: 28, opacity: 0, scale: 0.97, duration: 0.5, ease: "power3.out" });
      gsap.from("[data-ball]", { y: -340, rotate: -140, opacity: 0, duration: 1.15, ease: "bounce.out", delay: 0.15 });
      gsap.from("[data-ref]", { opacity: 0, y: 10, duration: 0.4, ease: "power2.out", delay: 0.55 });
      gsap.from("[data-rest]", { opacity: 0, y: 12, duration: 0.4, stagger: 0.07, ease: "power2.out", delay: 0.7 });
    }, root);
    return () => ctx.revert();
  }, []);

  const rows: [string, string][] = [
    ["Date", longDate(booking.date)],
    ["Time", formatRange(booking.startHour, booking.hours)],
    ["Court", `${courtName} · ${booking.hours} ${booking.hours === 1 ? "hour" : "hours"}`],
    ["Players", `${booking.players} · ${booking.name}`],
  ];

  return (
    <div ref={root} className="mx-auto w-full max-w-[460px] pt-10">
      <div className="relative">
        <span data-ball className="absolute -top-8 right-6 z-20 size-[68px]">
          <Ball className="size-full drop-shadow-[0_10px_8px_rgba(12,26,43,0.35)]" />
        </span>
        <div data-ticket className="overflow-hidden rounded-[1.75rem] bg-white shadow-[0_30px_60px_-30px_rgba(12,26,43,0.55)] ring-1 ring-line">
          <div className="relative bg-court px-6 pb-7 pt-6 text-paper">
            <CourtLines />
            <div className="relative">
              <p className="flex items-center gap-2 text-sm font-semibold text-paper/90">
                <span className="flex size-6 items-center justify-center rounded-full bg-optic text-ink">
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                </span>
                You&apos;re booked at {brand.name}
              </p>
              <p data-ref className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-paper/70">
                Reference
              </p>
              <p data-ref className="font-display text-[64px] font-bold uppercase leading-[0.95] tracking-wide text-optic">
                {booking.ref}
              </p>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -top-3 left-0 size-6 -translate-x-1/2 rounded-full bg-paper ring-1 ring-line" aria-hidden />
            <div className="absolute -top-3 right-0 size-6 translate-x-1/2 rounded-full bg-paper ring-1 ring-line" aria-hidden />
            <div className="mx-5 border-t-2 border-dashed border-line" />
          </div>

          <div className="space-y-4 px-6 pb-6 pt-5">
            <dl className="space-y-3">
              {rows.map(([k, v]) => (
                <div key={k} data-rest className="flex items-baseline justify-between gap-4">
                  <dt className="text-sm text-muted">{k}</dt>
                  <dd className="text-right text-[15px] font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <div data-rest className="flex items-end justify-between rounded-2xl bg-paper px-4 py-3">
              <div>
                <p className="text-sm text-muted">Total</p>
                <p className="text-sm font-semibold text-ink">Pay at the court</p>
              </div>
              <p className="font-display text-5xl font-bold leading-none">{formatPeso(booking.total)}</p>
            </div>
            <div data-rest className="grid gap-2 pt-1 sm:grid-cols-2">
              <Button variant="dark" onClick={() => downloadICS(booking, courtName)} className="sm:col-span-2">
                <CalendarPlus className="size-5" aria-hidden />
                Add to calendar
              </Button>
              <Button variant="ghost" onClick={onAnother}>
                <Plus className="size-5" aria-hidden />
                Book another
              </Button>
              <Link href="/my-bookings" className={buttonClass("ghost")}>
                My bookings
              </Link>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-4 text-center text-sm text-muted">Screenshot this or find it later in My bookings.</p>
    </div>
  );
}
