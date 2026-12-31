"use client";

import { useLayoutEffect, useRef, type Ref } from "react";
import Link from "next/link";
import gsap from "gsap";
import { CalendarPlus, Check, Plus } from "lucide-react";
import { BALL_IMG } from "@/lib/img";
import { formatPeso, formatRange } from "@/lib/schedule";
import type { Booking } from "@/lib/types";
import { buttonClass, Button } from "@/components/ui/Button";
import { longDate } from "./dates";
import { downloadICS } from "./ics";

/** How the ticket arrives: grown out of the summary, risen on its own, or already there. */
export type Entrance = "morph" | "rise" | "none";

function CourtLines() {
  return (
    <svg aria-hidden viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full text-paper/[0.09]">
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

interface Props {
  booking: Booking;
  courtName: string;
  onAnother: () => void;
  entrance: Entrance;
  /** true only while the view transition is running */
  morphing: boolean;
  headingRef: Ref<HTMLHeadingElement>;
}

export function Ticket({ booking, courtName, onAnother, entrance, morphing, headingRef }: Props) {
  const root = useRef<HTMLDivElement>(null);
  // decided once: the entrance never replays when the morph flag drops
  const how = useRef(entrance);

  useLayoutEffect(() => {
    const mode = how.current;
    if (mode === "none" || !root.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      if (mode === "rise") gsap.from("[data-ticket]", { y: 28, opacity: 0, scale: 0.97, duration: 0.45, ease: "power3.out", clearProps: "all" });
      // the container lands first, its contents settle just after
      const settle = mode === "morph" ? 0.3 : 0.22;
      gsap.from("[data-rest]", { opacity: 0, y: 12, duration: 0.36, stagger: 0.05, ease: "power3.out", delay: settle, clearProps: "all" });
      // the ball falls, squashes once, rests as a circle
      gsap
        .timeline({ delay: mode === "morph" ? 0.5 : 0.35 })
        .set("[data-ball]", { transformOrigin: "50% 100%" })
        .from("[data-ball]", { y: -190, duration: 0.46, ease: "power2.in" }, 0)
        .from("[data-ball] img", { rotate: -45, duration: 0.46, ease: "none" }, 0)
        .to("[data-ball]", { scaleX: 1.18, scaleY: 0.78, duration: 0.08, ease: "power1.out" })
        .to("[data-ball]", { scaleX: 1, scaleY: 1, duration: 0.22, ease: "power2.out", clearProps: "all" });
      gsap.from("[data-ball]", { opacity: 0, duration: 0.12, delay: mode === "morph" ? 0.5 : 0.35 });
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
    <div ref={root} className="mx-auto w-full max-w-[460px] pt-10 tabular-nums">
      <div className="relative">
        <span data-ball className="absolute -top-8 right-6 z-20 size-[68px] drop-shadow-[0_10px_8px_rgba(12,26,43,0.35)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- static export, already sized */}
          <img src={BALL_IMG} width={288} height={288} alt="" className="size-full" />
        </span>
        <div
          data-ticket
          style={morphing ? { viewTransitionName: "dy-summary" } : undefined}
          className="overflow-hidden rounded-[1.75rem] bg-white shadow-[0_30px_60px_-30px_rgba(12,26,43,0.55)] ring-1 ring-line"
        >
          <div className="@container relative bg-court px-[min(1.5rem,7%)] pb-7 pt-6 text-paper">
            <CourtLines />
            <div className="relative">
              <h2 ref={headingRef} tabIndex={-1} className="flex w-fit items-center gap-2 pr-1 text-sm font-semibold text-paper/90">
                <span className="flex size-6 items-center justify-center rounded-full bg-optic text-ink">
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                </span>
                You&apos;re booked
              </h2>
              <p data-rest className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-paper/70">
                Reference
              </p>
              <p data-rest className="whitespace-nowrap font-display text-[min(4rem,22cqw)] font-bold uppercase leading-[0.95] tracking-wide text-optic">
                {booking.ref}
              </p>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -top-3 left-0 size-6 -translate-x-1/2 rounded-full bg-paper ring-1 ring-line" aria-hidden />
            <div className="absolute -top-3 right-0 size-6 translate-x-1/2 rounded-full bg-paper ring-1 ring-line" aria-hidden />
            <div className="mx-5 border-t-2 border-dashed border-line" />
          </div>

          <div className="space-y-4 px-[min(1.5rem,7%)] pb-6 pt-5">
            <dl className="space-y-3">
              {rows.map(([k, v]) => (
                <div key={k} data-rest className="flex items-baseline justify-between gap-4">
                  <dt className="text-sm text-muted">{k}</dt>
                  <dd className="min-w-0 text-right text-[15px] font-semibold [overflow-wrap:anywhere]">{v}</dd>
                </div>
              ))}
            </dl>
            <div data-rest className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 rounded-2xl bg-paper px-4 py-3">
              <div className="whitespace-nowrap">
                <p className="text-sm text-muted">Total</p>
                <p className="text-sm font-semibold text-ink">Pay at the court</p>
              </div>
              <p className="ml-auto font-display text-5xl font-bold leading-none">{formatPeso(booking.total)}</p>
            </div>
            <div data-rest className="grid gap-2 pt-1 sm:grid-cols-2">
              <Button variant="dark" onClick={() => downloadICS(booking, courtName)} className="text-center leading-tight sm:col-span-2">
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
    </div>
  );
}
