"use client";

import { useEffect, useRef, type RefObject } from "react";
import { CalendarDays, Clock3, Loader2 } from "lucide-react";
import { formatPeso, formatRange } from "@/lib/schedule";
import { Button } from "@/components/ui/Button";
import { Odometer } from "@/components/ui/Odometer";
import { shortDate } from "./dates";
import { DurationControl, type DurationProps } from "./DurationControl";
import type { ISODate } from "@/lib/types";

export interface BreakdownLine {
  label: "peak" | "off-peak";
  hours: number;
  rate: number;
}

/** Confirm button: label, then working, then a drawn tick. */
export type Phase = "idle" | "working" | "done";

export interface SummaryProps {
  date: ISODate;
  start: number | null;
  hours: number;
  total: number;
  lines: BreakdownLine[];
  /** the day's rates and open hours, shown before a time is picked */
  rates: { label: BreakdownLine["label"]; rate: number }[];
  openHours: number;
  actionLabel: string;
  actionDisabled: boolean;
  phase: Phase;
  error: string | null;
  onAction: () => void;
  duration: DurationProps;
}

/** `surface` is the dark block that turns into the ticket. */
type Placed = SummaryProps & { surface: RefObject<HTMLDivElement | null> };

/** Disabled = quiet outline on the dark surface (not dimmed yellow). Local override; Button stays untouched. */
const DISABLED =
  "disabled:bg-transparent! disabled:text-paper/55! disabled:opacity-100! disabled:shadow-none! disabled:ring-1 disabled:ring-inset disabled:ring-paper/25";

const rangeOfRates = (rates: SummaryProps["rates"]) => {
  const all = rates.map((r) => r.rate);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  return lo === hi ? formatPeso(lo) : `${formatPeso(lo)}–${hi.toLocaleString("en-PH")}`;
};

function Action({ p, className }: { p: SummaryProps; className: string }) {
  const busy = p.phase !== "idle";
  return (
    <Button
      disabled={p.actionDisabled}
      aria-disabled={busy || undefined}
      aria-label={p.phase === "working" ? "Booking" : p.phase === "done" ? "Booked" : undefined}
      onClick={p.onAction}
      className={`min-h-12 ${className} ${DISABLED}`}
    >
      {/* all states share one cell, so the button never changes width */}
      <span className="grid place-items-center [&>*]:[grid-area:1/1]">
        <span className="invisible" aria-hidden>
          Confirm booking
        </span>
        <span className={`transition-opacity duration-150 ${busy ? "opacity-0" : ""}`}>{p.actionLabel}</span>
        {p.phase === "working" && <Loader2 className="size-5 animate-spin" aria-hidden />}
        {p.phase === "done" && (
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path className="dy-tick" pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
    </Button>
  );
}

/** Desktop: sticky side card. */
export function SummaryCard({ surface, ...p }: Placed) {
  const has = p.start !== null;
  return (
    <div ref={surface} className="rounded-[1.5rem] bg-ink p-6 tabular-nums text-paper shadow-[0_24px_50px_-28px_rgba(12,26,43,0.9)]">
      <div className="space-y-3 text-[15px]">
        <p className="flex items-center gap-3">
          <CalendarDays className="size-5 text-optic" aria-hidden />
          <span className="font-semibold">{shortDate(p.date)}</span>
        </p>
        <p className="flex items-center gap-3">
          <Clock3 className="size-5 text-optic" aria-hidden />
          <span className={has ? "font-semibold" : "text-paper/70"}>
            {has ? `${formatRange(p.start!, p.hours)} · ${p.hours} h` : p.openHours ? `${p.openHours}h open` : "Full"}
          </span>
        </p>
      </div>

      <div className={`transition-[margin] duration-[280ms] ${has ? "mt-4" : ""}`}>
        <DurationControl {...p.duration} />
      </div>

      <div className="my-5 h-[65px] space-y-1.5 border-t border-dashed border-paper/20 pt-4 text-sm text-paper/75">
        {has
          ? p.lines.map((l) => (
              <p key={l.label} className="flex justify-between">
                <span>
                  {l.hours} h {l.label} × {formatPeso(l.rate)}
                </span>
                <span>{formatPeso(l.hours * l.rate)}</span>
              </p>
            ))
          : p.rates.map((r) => (
              <p key={r.label} className="flex justify-between">
                <span>{r.label === "peak" ? "Peak" : "Off-peak"}</span>
                <span>{formatPeso(r.rate)} / h</span>
              </p>
            ))}
      </div>

      <div className="mb-5 flex h-12 items-end justify-between">
        <span className="text-sm text-paper/70">{has ? "Total" : "Per hour"}</span>
        {has ? (
          <Odometer value={formatPeso(p.total)} className="font-display text-5xl font-bold leading-none text-optic" />
        ) : (
          <span className="font-display text-5xl font-bold leading-none text-paper/60">{rangeOfRates(p.rates)}</span>
        )}
      </div>
      <p className={`text-sm text-[#ffb4a6] ${p.error ? "mb-3" : ""}`} role="alert">
        {p.error}
      </p>
      <Action p={p} className="w-full" />
      <p className="mt-3 text-center text-xs text-paper/60">Pay at the court</p>
    </div>
  );
}

/** Mobile: fixed bottom bar. */
export function SummaryBar({ surface, ...p }: Placed) {
  const has = p.start !== null;
  const up = has || !!p.error; // nothing to sum up until a time is picked
  const room = useRef<HTMLDivElement>(null);
  // the page keeps exactly the bar's height free at its end, however tall the text makes it
  useEffect(() => {
    const bar = surface.current;
    if (!bar) return;
    const ro = new ResizeObserver(() => {
      if (room.current) room.current.style.height = `${bar.offsetHeight + 8}px`;
    });
    ro.observe(bar);
    return () => ro.disconnect();
  }, [surface]);
  return (
    <>
    <div ref={room} aria-hidden />
    <div
      ref={surface}
      inert={!up}
      className={`${up ? "translate-y-0" : "translate-y-[110%]"} transition-transform duration-[380ms] ease-[var(--ease-out-quint)] fixed inset-x-0 bottom-0 z-[var(--z-nav)] rounded-t-[1.5rem] bg-ink px-4 pt-3 tabular-nums text-paper shadow-[0_-18px_40px_-20px_rgba(12,26,43,0.8)] pb-[max(0.75rem,env(safe-area-inset-bottom))]`}
    >
      <p role="alert" className={p.error ? "mb-2 rounded-lg bg-danger/25 px-3 py-2 text-sm text-[#ffd2c9]" : "sr-only"}>
        {p.error}
      </p>
      <p className="flex flex-wrap justify-between gap-x-3 whitespace-nowrap text-[0.8125rem] leading-tight text-paper/75">
        <span>{shortDate(p.date)}</span>
        <span>{has ? `${formatRange(p.start!, p.hours)} · ${p.hours} h` : p.openHours ? `${p.openHours}h open` : "Full"}</span>
      </p>
      <div className={has ? "mt-1.5" : ""}>
        <DurationControl {...p.duration} />
      </div>
      {p.lines.length > 1 && (
        <p className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-xs text-paper/75">
          {p.lines.map((l) => (
            <span key={l.label} className="whitespace-nowrap">
              {l.hours} h {l.label} {formatPeso(l.hours * l.rate)}
            </span>
          ))}
        </p>
      )}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <p className="flex h-8 items-end gap-1.5">
          {has ? (
            <Odometer value={formatPeso(p.total)} className="font-display text-[32px] font-bold leading-none text-optic" />
          ) : (
            <>
              <span className="font-display text-[32px] font-bold leading-none text-paper/60">{rangeOfRates(p.rates)}</span>
              <span className="pb-0.5 text-[13px] leading-none text-paper/70">/ h</span>
            </>
          )}
        </p>
        <Action p={p} className="ml-auto shrink-0 px-[clamp(0.5rem,4vw,1.25rem)]!" />
      </div>
    </div>
    </>
  );
}
