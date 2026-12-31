"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Odometer } from "@/components/ui/Odometer";
import { addDays, formatHour, formatPeso, formatRange, toISODate } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { ISODate } from "@/lib/types";
import { BookingSheet } from "./BookingSheet";
import { PayChip, Toolbar } from "./Chips";
import { fmtDay, reasonLabel, useNow } from "./lib";

const ROW = 72; // px per hour
const GUTTER = 84;

export function TodayView() {
  const settings = useStore((s) => s.settings);
  const allBookings = useStore((s) => s.bookings);
  const allBlocks = useStore((s) => s.blocks);
  const now = useNow();
  const today = toISODate(now);
  const [date, setDate] = useState<ISODate>(today);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showEarly, setShowEarly] = useState(false);

  // A new day slides in from the side travelled toward. Restarting cancels the last one, so fast taps never queue.
  const dayLayer = useRef<HTMLDivElement>(null);
  const shownDate = useRef(date);
  useLayoutEffect(() => {
    const el = dayLayer.current;
    const from = shownDate.current;
    shownDate.current = date;
    if (!el || from === date) return;
    el.getAnimations().forEach((a) => a.cancel());
    const shift = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : date > from ? 36 : -36;
    el.animate(
      [
        { transform: `translateX(${shift}px)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [date]);

  const { openHour, closeHour } = settings;
  const bookings = useMemo(
    () => allBookings.filter((b) => b.date === date && b.status !== "cancelled"),
    [allBookings, date],
  );
  const blocks = useMemo(() => allBlocks.filter((b) => b.date === date), [allBlocks, date]);

  const stats = useMemo(() => {
    const blocked = blocks.reduce(
      (n, b) => n + Math.max(0, Math.min(closeHour, b.startHour + b.hours) - Math.max(openHour, b.startHour)),
      0,
    );
    const openHours = Math.max(0, closeHour - openHour - blocked);
    const counted = bookings.filter((b) => b.status !== "no_show");
    const booked = counted.reduce((n, b) => n + b.hours, 0);
    const collected = counted.filter((b) => b.paymentStatus === "paid").reduce((n, b) => n + b.total, 0);
    const pending = counted.filter((b) => b.paymentStatus !== "paid").reduce((n, b) => n + b.total, 0);
    return { openHours, booked, collected, pending, pct: openHours ? Math.round((booked / openHours) * 100) : 0 };
  }, [bookings, blocks, openHour, closeHour]);

  const nowPos = now.getHours() + now.getMinutes() / 60;
  // Today starts an hour before now; what is over folds into one row, so the day's numbers stay on screen.
  let from = openHour;
  if (date === today && nowPos < closeHour) {
    from = Math.max(openHour, Math.floor(nowPos) - 1);
    for (const b of [...bookings, ...blocks]) if (b.startHour < from && b.startHour + b.hours > from) from = Math.max(openHour, b.startHour);
    if (from - openHour < 2) from = openHour;
  }
  const foldedTo = from;
  if (showEarly) from = openHour;
  const early = bookings.filter((b) => b.startHour < foldedTo).length;
  const shown = <T extends { startHour: number }>(list: T[]) => list.filter((b) => b.startHour >= from);
  const hours = Array.from({ length: closeHour - from }, (_, i) => from + i);
  const height = hours.length * ROW;
  const showNow = date === today && nowPos >= openHour && nowPos <= closeHour;
  const pastPx =
    date < today ? height : date === today ? Math.max(0, Math.min(height, (nowPos - from) * ROW)) : 0;

  const count = bookings.length;
  const meta = `${fmtDay(date)} · ${count} ${count === 1 ? "booking" : "bookings"}`;
  const navBtn =
    "grid size-11 cursor-pointer place-items-center rounded-full bg-paper-2 text-ink transition-[background-color,transform] duration-150 hover:bg-line active:scale-95";

  return (
    <div>
      <h1 className="sr-only">Today</h1>
      <Toolbar meta={meta}>
        <button className={navBtn} onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">
          <ChevronLeft size={20} />
        </button>
        <button
          className={`min-h-11 rounded-full px-4 text-[15px] font-semibold transition-[background-color,color,transform] duration-200 ${date === today ? "cursor-default bg-optic text-ink" : "cursor-pointer bg-ink text-paper active:scale-95"}`}
          onClick={() => setDate(today)}
          aria-current={date === today ? "date" : undefined}
        >
          Today
        </button>
        <button className={navBtn} onClick={() => setDate(addDays(date, 1))} aria-label="Next day">
          <ChevronRight size={20} />
        </button>
      </Toolbar>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Bookings" value={String(count)} />
        <Stat label="Utilization" value={`${stats.pct}%`} note={`${stats.booked} of ${stats.openHours} h`} />
        <Stat label="Collected" value={formatPeso(stats.collected)} tone="ok" />
        <Stat label="Pending" value={formatPeso(stats.pending)} />
      </div>

      <div className="mt-5 overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-line">
      {foldedTo > openHour && (
        <button
          type="button"
          aria-expanded={showEarly}
          onClick={() => setShowEarly((v) => !v)}
          className="flex min-h-12 w-full cursor-pointer items-center gap-2 bg-paper-2/70 px-4 text-left text-[14px] font-medium tabular-nums text-muted transition-colors hover:bg-paper-2 focus-visible:!-outline-offset-3"
        >
          <ChevronDown size={18} className={`transition-transform duration-200 ${showEarly ? "rotate-180" : ""}`} aria-hidden />
          {formatRange(openHour, foldedTo - openHour)}
          {early > 0 && <span className="ml-auto text-ink">{early} {early === 1 ? "booking" : "bookings"}</span>}
        </button>
      )}
      <div className="relative overflow-hidden" style={{ height }}>
        {pastPx > 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 bg-paper-2/70" style={{ height: pastPx }} />
        )}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-line" style={{ left: GUTTER }} />
        {hours.map((h, i) => (
          <div key={h} className="absolute inset-x-0 border-t border-line" style={{ top: i * ROW, height: ROW }}>
            <span className="absolute left-0 top-1.5 whitespace-nowrap pr-3 text-right text-xs font-medium text-muted" style={{ width: GUTTER }}>
              {formatHour(h)}
            </span>
          </div>
        ))}

        <div ref={dayLayer} data-day-layer className="absolute inset-0">
          {shown(blocks).map((b) => (
            <div
              key={b.id}
              className="adm-hatch absolute right-2 flex flex-col rounded-xl border border-ink/20 bg-paper-2 px-3 py-2"
              style={{ top: (b.startHour - from) * ROW + 2, height: b.hours * ROW - 4, left: GUTTER + 4 }}
            >
              <p className="text-sm font-semibold">{reasonLabel(b.reason)}</p>
              {b.note && <p className="truncate text-xs text-ink">{b.note}</p>}
            </div>
          ))}

          {shown(bookings).map((b) => {
            const tone = b.status === "completed" ? "bg-turf-deep" : b.status === "no_show" ? "bg-danger" : "bg-court";
            return (
            <button
              type="button"
              key={b.id}
              data-key={b.id}
              onClick={(e) => {
                e.currentTarget.focus({ preventScroll: true });
                setOpenId(b.id);
              }}
              style={{ top: (b.startHour - from) * ROW + 2, height: b.hours * ROW - 4, left: GUTTER + 4 }}
              className={`absolute right-2 flex cursor-pointer flex-col justify-start gap-0.5 overflow-hidden rounded-xl px-3 py-2 text-left text-paper shadow-sm transition-transform duration-150 active:scale-[0.99] ${tone}`}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className={`relative z-20 truncate pr-1 font-display text-xl font-semibold uppercase leading-tight tracking-wide ${tone}`}>{b.name}</span>
                <span className={`relative z-20 flex shrink-0 rounded-full ${tone}`}>
                  <PayChip status={b.paymentStatus} onDark />
                </span>
              </span>
              {/* text sits over the now line, so the line never strikes it through */}
              <span className={`relative z-20 w-fit max-w-full truncate pr-1 text-[13px] tabular-nums ${tone}`}>
                {formatRange(b.startHour, b.hours)} · {b.players} players
                {b.status === "completed" ? " · Completed" : b.status === "no_show" ? " · No-show" : ""}
              </span>
            </button>
            );
          })}
        </div>

        {showNow && (
          <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: (nowPos - from) * ROW }}>
            <span className="-ml-1 size-2.5 rounded-full bg-danger" style={{ marginLeft: GUTTER - 5 }} />
            <span className="h-0.5 flex-1 bg-danger" />
          </div>
        )}
      </div>
      </div>

      <BookingSheet id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "ok" }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-white p-4 ring-1 ring-line">
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className={`font-display text-4xl font-semibold leading-none tracking-wide ${tone === "ok" ? "text-turf-deep" : ""}`}>
        <Odometer value={value} />
      </p>
      {note && <p className="mt-1 text-[13px] tabular-nums text-muted">{note}</p>}
    </div>
  );
}
