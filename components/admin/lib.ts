"use client";

import { useEffect, useState } from "react";
import { clubNow, fromISODate } from "@/lib/schedule";
import { phoneKey } from "@/lib/store";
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

/** One CSV field. Text that a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvEscape(v: string | number | undefined) {
  let s = String(v ?? "");
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Spaced, so spreadsheets keep it as text and the leading 0 survives. */
export function csvPhone(phone: string) {
  const key = phoneKey(phone);
  if (key.length === 10 && key.startsWith("9")) return `0${key.slice(0, 3)} ${key.slice(3, 6)} ${key.slice(6)}`;
  return phone.replace(/^(\d{4})(?=\d)/, "$1 ");
}

/**
 * Phone search. Full numbers match however they are written (0917..., +63 917..., 63917...);
 * any run of digits from the middle still matches too.
 */
export function phoneMatches(phone: string, term: string) {
  if (!/^[+\d\s().-]+$/.test(term)) return false;
  const digits = term.replace(/\D/g, "");
  if (digits.length < 2) return false;
  const full = phone.replace(/\D/g, "");
  if (full.includes(digits)) return true;
  if (digits.length < 4) return false;
  const key = phoneKey(phone);
  const local = /^(\+63|0)/.test(term) ? digits.replace(/^(63|0)/, "") : digits;
  return key.includes(phoneKey(digits)) || key.startsWith(local);
}
