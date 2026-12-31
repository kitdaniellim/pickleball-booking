"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ISODate } from "@/lib/types";
import { dayNum, monthLong, monthShort, weekdayShort } from "./dates";

export interface DayInfo {
  iso: ISODate;
  open: number;
  total: number;
}

interface Props {
  days: DayInfo[];
  today: ISODate;
  tomorrow: ISODate;
  value: ISODate;
  onChange: (iso: ISODate) => void;
}

export function DateStrip({ days, today, tomorrow, value, onChange }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const first = useRef(true);
  useEffect(() => {
    const el = refs.current[value];
    const box = rail.current;
    if (!el || !box) return;
    const target = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({ left: Math.max(0, target), behavior: reduce || first.current ? "auto" : "smooth" });
    first.current = false;
  }, [value]);

  /** first and last day on screen: the month label says what is actually visible */
  const [seen, setSeen] = useState<[number, number]>([0, 0]);
  const look = () => {
    const box = rail.current;
    if (!box) return;
    const on = days.flatMap((d, i) => {
      const el = refs.current[d.iso];
      if (!el) return [];
      const mid = el.offsetLeft + el.offsetWidth / 2 - box.scrollLeft;
      return mid > 0 && mid < box.clientWidth ? [i] : [];
    });
    if (on.length) setSeen((cur) => (cur[0] === on[0] && cur[1] === on[on.length - 1] ? cur : [on[0], on[on.length - 1]]));
  };
  useEffect(() => {
    const box = rail.current;
    if (!box) return;
    const ro = new ResizeObserver(look);
    ro.observe(box);
    return () => ro.disconnect();
  });
  const from = days[seen[0]]?.iso ?? value;
  const to = days[seen[1]]?.iso ?? value;
  const month =
    monthLong(from) === monthLong(to)
      ? monthLong(from)
      : from.slice(0, 4) === to.slice(0, 4)
        ? `${monthShort(from)} – ${monthShort(to)} ${to.slice(0, 4)}`
        : `${monthShort(from)} ${from.slice(0, 4)} – ${monthShort(to)} ${to.slice(0, 4)}`;

  const move = (delta: number) => {
    const i = days.findIndex((d) => d.iso === value);
    const next = days[Math.min(days.length - 1, Math.max(0, i + delta))];
    if (next && next.iso !== value) {
      onChange(next.iso);
      refs.current[next.iso]?.focus({ preventScroll: true });
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") move(-1);
    else if (e.key === "Home") move(-days.length);
    else if (e.key === "End") move(days.length);
    else return;
    e.preventDefault();
  };

  const nudge = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * 280, behavior: "smooth" });

  return (
    <div className="relative">
      <p className="mb-2 text-sm text-muted">{month}</p>
      <div
        ref={rail}
        onScroll={look}
        role="radiogroup"
        aria-label="Date"
        onKeyDown={onKey}
        className="relative isolate -mx-4 flex snap-x snap-proximity gap-[8px] overflow-x-auto px-4 pb-3 pt-1 [mask-image:linear-gradient(to_right,transparent,#000_16px,#000_calc(100%-16px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* the selected day's ground: cards are a fixed width, so it glides by index */}
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-3 left-4 top-1 z-[1] w-[78px] rounded-2xl bg-ink shadow-[0_10px_24px_-14px_rgba(12,26,43,0.9)] transition-transform duration-300 ease-[var(--ease-out-quint)]"
          style={{ transform: `translateX(${Math.max(0, days.findIndex((d) => d.iso === value)) * 86}px)` }}
        />
        {days.map((d) => {
          const selected = d.iso === value;
          const full = d.open === 0;
          const label = d.iso === today ? "Today" : d.iso === tomorrow ? "Tomorrow" : weekdayShort(d.iso);
          const ratio = d.total ? d.open / d.total : 0;
          return (
            <button
              key={d.iso}
              ref={(el) => {
                refs.current[d.iso] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${label}, ${monthShort(d.iso)} ${dayNum(d.iso)}, ${full ? "fully booked" : `${d.open} open hours`}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(d.iso)}
              className="group relative flex min-h-[98px] w-[78px] shrink-0 cursor-pointer snap-center rounded-2xl text-center"
            >
              <span className="absolute inset-0 rounded-2xl bg-white ring-1 ring-inset ring-line transition-[scale,box-shadow] duration-150 group-hover:ring-ink/40 group-active:scale-[0.96]" />
              <span
                className={`relative z-[2] flex w-full flex-col items-center justify-between px-2 py-2.5 tabular-nums transition-[color,scale] duration-200 group-active:scale-[0.96] ${selected ? "text-paper" : "text-ink"}`}
              >
                <span className={`text-[11px] font-semibold uppercase tracking-wider ${selected ? "text-paper/70" : "text-muted"}`}>{label}</span>
                <span className="font-display text-[30px] font-bold leading-none">{dayNum(d.iso)}</span>
                <span className="flex w-full flex-col items-center gap-1">
                  <span className={`h-1 w-full overflow-hidden rounded-full ${selected ? "bg-paper/20" : "bg-paper-2"}`}>
                    <span
                      className={`block h-full origin-left rounded-full transition-transform duration-500 ease-out ${selected ? "bg-optic" : "bg-turf"}`}
                      style={{ transform: `scaleX(${ratio})` }}
                    />
                  </span>
                  <span className={`text-[11px] font-medium leading-none ${selected ? "text-paper/80" : full ? "text-danger" : "text-muted"}`}>
                    {full ? "Full" : `${d.open}h open`}
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-1 hidden justify-end gap-2 lg:flex">
        <button type="button" onClick={() => nudge(-1)} aria-label="Scroll dates back" className="flex size-11 items-center justify-center rounded-full ring-1 ring-inset ring-ink/20 transition-colors hover:bg-ink/5">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <button type="button" onClick={() => nudge(1)} aria-label="Scroll dates forward" className="flex size-11 items-center justify-center rounded-full ring-1 ring-inset ring-ink/20 transition-colors hover:bg-ink/5">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
