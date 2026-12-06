"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
  const nowRef = useRef<HTMLDivElement>(null);

  // On first paint, bring the "now" line (or nothing, on other days) into view.
  useEffect(() => {
    nowRef.current?.scrollIntoView({ block: "center" });
  }, []);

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

  const hours = Array.from({ length: closeHour - openHour }, (_, i) => openHour + i);
  const height = hours.length * ROW;
  const nowPos = now.getHours() + now.getMinutes() / 60;
  const showNow = date === today && nowPos >= openHour && nowPos <= closeHour;
  const pastPx =
    date < today ? height : date === today ? Math.max(0, Math.min(height, (nowPos - openHour) * ROW)) : 0;

  const count = bookings.length;
  const meta = `${fmtDay(date)} · ${count} ${count === 1 ? "booking" : "bookings"}`;
  const navBtn =
    "grid size-11 cursor-pointer place-items-center rounded-full bg-paper-2 text-ink transition-[background-color,transform] duration-150 hover:bg-line active:scale-95";

  return (
    <div>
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

      <div className="relative mt-5 overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-line" style={{ height }}>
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

        {blocks.map((b) => (
          <div
            key={b.id}
            className="adm-hatch adm-rise absolute right-2 flex flex-col justify-center rounded-xl border border-ink/20 bg-paper-2 px-3"
            style={{ top: (b.startHour - openHour) * ROW + 2, height: b.hours * ROW - 4, left: GUTTER + 4 }}
          >
            <p className="text-sm font-semibold">{reasonLabel(b.reason)}</p>
            {b.note && <p className="truncate text-xs text-muted">{b.note}</p>}
          </div>
        ))}

        {bookings.map((b, i) => (
          <button
            key={b.id}
            onClick={() => setOpenId(b.id)}
            style={{
              top: (b.startHour - openHour) * ROW + 2,
              height: b.hours * ROW - 4,
              left: GUTTER + 4,
              animationDelay: `${i * 40}ms`,
            }}
            className={`adm-rise absolute right-2 flex cursor-pointer flex-col justify-center gap-0.5 rounded-xl px-3 py-1.5 text-left text-paper shadow-sm transition-transform duration-150 active:scale-[0.99] ${
              b.status === "completed" ? "bg-turf-deep" : b.status === "no_show" ? "bg-danger" : "bg-court"
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate font-display text-xl font-semibold uppercase leading-tight tracking-wide">{b.name}</span>
              <PayChip status={b.paymentStatus} onDark />
            </span>
            <span className="truncate text-[13px] text-paper/80">
              {formatRange(b.startHour, b.hours)} · {b.players} players
              {b.status === "completed" ? " · Completed" : b.status === "no_show" ? " · No-show" : ""}
            </span>
          </button>
        ))}

        {showNow && (
          <div ref={nowRef} className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: (nowPos - openHour) * ROW }}>
            <span className="-ml-1 size-2.5 rounded-full bg-danger" style={{ marginLeft: GUTTER - 5 }} />
            <span className="h-0.5 flex-1 bg-danger" />
          </div>
        )}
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
        {value}
      </p>
      {note && <p className="mt-1 text-[13px] text-muted">{note}</p>}
    </div>
  );
}
