"use client";

import { useEffect, useState } from "react";
import { clubNow, fromISODate } from "@/lib/schedule";
import type { Block, BlockReason, Booking, ISODate } from "@/lib/types";

/** Current time, refreshed on an interval. Only call from components that render after hydration. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => clubNow());
  useEffect(() => {
    const id = setInterval(() => setNow(clubNow()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function fmtDay(iso: ISODate, long = false) {
  return fromISODate(iso).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(long ? { year: "numeric" } : {}),
  });
}

export const REASONS: { value: BlockReason; label: string }[] = [
  { value: "maintenance", label: "Maintenance" },
  { value: "event", label: "Event" },
  { value: "private", label: "Private" },
  { value: "closed", label: "Closed" },
];
export const reasonLabel = (r: BlockReason) => REASONS.find((x) => x.value === r)?.label ?? r;

export const bookingEnd = (b: Booking) => b.startHour + b.hours;

export function bookingEnded(b: Booking, now: Date) {
  const end = fromISODate(b.date);
  end.setHours(bookingEnd(b), 0, 0, 0);
  return end <= now;
}

/** Live (not cancelled) bookings that overlap [startHour, startHour+hours) on a date. */
export function conflictsFor(bookings: Booking[], date: ISODate, startHour: number, hours: number) {
  return bookings
    .filter(
      (b) =>
        b.date === date && b.status !== "cancelled" && b.startHour < startHour + hours && startHour < bookingEnd(b),
    )
    .sort((a, b) => a.startHour - b.startHour);
}

export const blockCovers = (b: Block, date: ISODate, hour: number) =>
  b.date === date && hour >= b.startHour && hour < b.startHour + b.hours;

export function csvEscape(v: string | number | undefined) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
