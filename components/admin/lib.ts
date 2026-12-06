"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { fromISODate } from "@/lib/schedule";
import type { Block, BlockReason, Booking, ISODate } from "@/lib/types";

/**
 * MVP admin lock. The PIN lives in lib/brand.ts and the unlocked flag in sessionStorage.
 * This is a demo gate, not security: Supabase Auth (staff accounts + RLS) replaces it.
 */
const SESSION_KEY = "dink-yard-admin-unlocked";
const listeners = new Set<() => void>();

export type LockState = "unknown" | "locked" | "open";

function readLock(): LockState {
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1" ? "open" : "locked";
  } catch {
    return "locked";
  }
}

export function setUnlocked(on: boolean) {
  try {
    if (on) sessionStorage.setItem(SESSION_KEY, "1");
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode: stay locked */
  }
  listeners.forEach((l) => l());
}

export function useLock(): LockState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readLock,
    () => "unknown",
  );
}

/** Current time, refreshed on an interval. Only call from components that render after hydration. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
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
