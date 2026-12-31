"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, clubNow, formatHour, formatPeso, fromISODate, slotsFor, todayISO } from "@/lib/schedule";
import { dayLabel, nextOpen, shortHour } from "@/lib/next-open";
import { useHydrated, useStore } from "@/lib/store";
import type { Slot } from "@/lib/types";

const WEEK = 7;

/**
 * One court means the whole week fits on one board. Every open hour is a link that lands on the booking
 * page with it picked. Colour is price. Phones read down the day, wide screens read across it.
 */
export function WeekBoard() {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings);
  const blocks = useStore((s) => s.blocks);
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.floor(settings.bookingWindowDays / WEEK));
  const boardRef = useRef<HTMLDivElement>(null);

  const { days, next, hours } = useMemo(() => {
    const n = settings.closeHour - settings.openHour;
    const hours = Array.from({ length: n }, (_, i) => settings.openHour + i);
    if (!hydrated) return { days: Array.from({ length: WEEK }, () => null), next: null, hours };
    const now = clubNow();
    const today = todayISO();
    const days = Array.from({ length: WEEK }, (_, i) => {
      const iso = addDays(today, page * WEEK + i);
      return { iso, label: dayLabel(iso, today), date: fromISODate(iso), slots: slotsFor(settings, iso, bookings, blocks, now) };
    });
    return { days, next: nextOpen(settings, bookings, blocks), hours };
  }, [hydrated, settings, bookings, blocks, page]);

  // When the ball lands on the board, the hours give way in a ring round the spot it hit.
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const onHit = (e: Event) => {
      const { x, pow } = (e as CustomEvent<{ x: number; pow: number }>).detail;
      const box = el.getBoundingClientRect();
      for (const c of el.querySelectorAll<HTMLElement>("[data-cell]")) {
        const b = c.getBoundingClientRect();
        const d = Math.hypot(b.left + b.width / 2 - x, (b.top - box.top) * 1.1);
        if (d > 460) continue;
        c.animate([{ transform: "none" }, { transform: `translateY(${(7 * pow * (1 - d / 460)).toFixed(1)}px) scale(${1 - 0.1 * pow * (1 - d / 460)})`, offset: 0.35 }, { transform: "none" }], {
          duration: 420,
          delay: d * 0.7,
          easing: "cubic-bezier(.22,1,.36,1)",
        });
      }
    };
    el.addEventListener("ball-hit", onHit);
    return () => el.removeEventListener("ball-hit", onHit);
  }, []);

  const flip = (d: number) => setPage((p) => Math.min(pages - 1, Math.max(0, p + d)));
  const arrow = "flex size-11 items-center justify-center rounded-full text-paper ring-1 ring-inset ring-paper/25 transition-[background-color,transform,opacity] duration-200 enabled:hover:bg-paper/10 enabled:active:scale-[0.94] disabled:opacity-30";

  return (
    <section id="week" className="scroll-mt-20 bg-ink px-4 py-14 text-paper sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-[clamp(2.6rem,9vw,5rem)] font-bold uppercase leading-[0.9] tracking-tight">{page === 0 ? "This week" : "Next week"}</h2>
          {pages > 1 && (
            <div className="flex gap-2">
              <button type="button" className={arrow} aria-label="This week" disabled={page === 0} onClick={() => flip(-1)}>
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <button type="button" className={arrow} aria-label="Next week" disabled={page === pages - 1} onClick={() => flip(1)}>
                <ChevronRight className="size-5" aria-hidden />
              </button>
            </div>
          )}
        </div>

        <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[15px] tabular-nums">
          <Key swatch="bg-paper">{hydrated ? formatPeso(settings.offPeakRate) : ""}</Key>
          <Key swatch="bg-dusk">{hydrated ? formatPeso(settings.peakRate) : ""}</Key>
          <Key swatch="week-taken">Booked</Key>
        </ul>

        <div
          ref={boardRef}
          data-ball-anchor
          className="week-board mt-5 grid gap-[3px]"
          style={{ "--hours": hours.length } as React.CSSProperties}
        >
          <div className="week-corner" aria-hidden />
          {/* the board is taller than a phone: give the ball somewhere to touch down half-way */}
          <span data-ball-anchor aria-hidden className="pointer-events-none lg:hidden" style={{ gridColumn: "2 / -1", gridRow: Math.ceil(hours.length / 2) + 2 }} />
          {hours.map((h, i) => (
            <div key={h} aria-hidden className="week-hour text-[13px] tabular-nums text-paper/70" style={{ "--h": i } as React.CSSProperties}>
              {shortHour(h)}
            </div>
          ))}
          {days.map((d, di) => (
            <div key={d?.iso ?? di} role="group" aria-label={d ? d.label : undefined} className="contents">
              <div className="week-day" style={{ "--d": di } as React.CSSProperties}>
                {d ? (
                  <>
                    <span className="block text-[13px] text-paper/70">{d.label === "Today" ? "Today" : d.date.toLocaleDateString("en-US", { weekday: "short" })}</span>
                    <span className="block font-display text-[22px] font-bold leading-none tabular-nums">{d.date.getDate()}</span>
                  </>
                ) : null}
              </div>
              {hours.map((h, hi) => (
                <Cell key={h} slot={d?.slots[hi]} iso={d?.iso} day={d?.label} isNext={!!d && next?.iso === d.iso && next.hour === h} style={{ "--d": di, "--h": hi } as React.CSSProperties} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Key({ swatch, children }: { swatch: string; children: React.ReactNode }) {
  return (
    <li className="flex min-h-5 items-center gap-2">
      <span className={`size-4 rounded-[4px] ${swatch}`} aria-hidden />
      {children}
    </li>
  );
}

function Cell({ slot, iso, day, isNext, style }: { slot?: Slot; iso?: string; day?: string; isNext: boolean; style: React.CSSProperties }) {
  const base = "week-cell block rounded-[5px]";
  if (!slot || !iso) return <div data-cell className={`${base} bg-paper/10`} style={style} />;
  if (slot.state !== "open")
    return <div data-cell className={`${base} ${slot.state === "past" ? "bg-paper/[0.07]" : "week-taken"}`} style={style} />;
  return (
    <Link
      data-cell
      href={`/book?date=${iso}&start=${slot.hour}`}
      aria-label={`${day}, ${formatHour(slot.hour)}, ${formatPeso(slot.price)}`}
      prefetch={false}
      style={style}
      className={`${base} group flex items-center justify-center text-[13px] font-semibold text-ink transition-[background-color,scale] duration-150 hover:bg-optic focus-visible:bg-optic active:scale-90 ${isNext ? "bg-optic" : slot.peak ? "bg-dusk" : "bg-paper"}`}
    >
      <span className={`whitespace-nowrap transition-opacity duration-150 ${isNext ? "" : "opacity-0 max-lg:hidden group-hover:opacity-100 group-focus-visible:opacity-100"}`} aria-hidden>
        {shortHour(slot.hour)}
      </span>
    </Link>
  );
}
