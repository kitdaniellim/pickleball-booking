import { brand } from "./brand";
import type { Block, Booking, ISODate, Settings, Slot } from "./types";

/** Pure scheduling helpers. No React, no store: easy to unit test and to move server-side later. */

export const pad = (n: number) => String(n).padStart(2, "0");

/** Local date -> "YYYY-MM-DD" (device local time; the club is single-timezone). */
export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISODate(iso: ISODate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: ISODate, n: number): ISODate {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

const clubClock = new Intl.DateTimeFormat("en-US", {
  timeZone: brand.timezone,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

/**
 * "Now" on the club's wall clock (Asia/Manila), as a Date whose local fields read Manila time.
 * Everything schedule-related compares against this, so a phone set to another timezone still
 * sees the right "past" slots and cancel windows. Only compare it with dates built from local
 * fields (fromISODate, new Date(y, m, d, h)), never with real UTC instants.
 */
export function clubNow(): Date {
  const parts = Object.fromEntries(clubClock.formatToParts(new Date()).map((p) => [p.type, p.value]));
  return new Date(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
}

export const todayISO = () => toISODate(clubNow());

/** 18 -> "6:00 PM", 18.5 not supported (whole-hour slots). */
export function formatHour(h: number): string {
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:00 ${h < 12 || h === 24 ? "AM" : "PM"}`;
}

export function formatRange(start: number, hours: number): string {
  return `${formatHour(start)} – ${formatHour(start + hours)}`;
}

export function formatPeso(n: number): string {
  return `₱${n.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;
}

export function isWeekend(iso: ISODate) {
  const day = fromISODate(iso).getDay();
  return day === 0 || day === 6;
}

export function isPeak(settings: Settings, iso: ISODate, hour: number) {
  return isWeekend(iso) || (hour >= settings.peakStart && hour < settings.peakEnd);
}

export function rateFor(settings: Settings, iso: ISODate, hour: number) {
  return isPeak(settings, iso, hour) ? settings.peakRate : settings.offPeakRate;
}

/** Total for a contiguous booking: each hour priced at its own rate. */
export function priceFor(settings: Settings, iso: ISODate, startHour: number, hours: number) {
  let t = 0;
  for (let h = startHour; h < startHour + hours; h++) t += rateFor(settings, iso, h);
  return t;
}

const overlaps = (aStart: number, aHours: number, bStart: number, bHours: number) =>
  aStart < bStart + bHours && bStart < aStart + aHours;

/** Slot grid for one day. `now` is injectable for tests. */
export function slotsFor(
  settings: Settings,
  iso: ISODate,
  bookings: Booking[],
  blocks: Block[],
  now: Date = clubNow(),
): Slot[] {
  const today = toISODate(now);
  const live = bookings.filter((b) => b.date === iso && b.status !== "cancelled");
  const dayBlocks = blocks.filter((b) => b.date === iso);
  const slots: Slot[] = [];
  for (let h = settings.openHour; h < settings.closeHour; h++) {
    let state: Slot["state"] = "open";
    if (iso < today || (iso === today && h <= now.getHours())) state = "past";
    else if (dayBlocks.some((b) => overlaps(h, 1, b.startHour, b.hours))) state = "blocked";
    else if (live.some((b) => overlaps(h, 1, b.startHour, b.hours))) state = "booked";
    slots.push({ hour: h, state, peak: isPeak(settings, iso, h), price: rateFor(settings, iso, h) });
  }
  return slots;
}

/** Longest run of open hours starting at `startHour`, capped at settings.maxHours. */
export function maxDurationFrom(settings: Settings, slots: Slot[], startHour: number) {
  let n = 0;
  for (const s of slots) {
    if (s.hour < startHour) continue;
    if (s.hour !== startHour + n || s.state !== "open") break;
    n++;
    if (n >= settings.maxHours) break;
  }
  return n;
}

/** True if [startHour, startHour+hours) is entirely open. Use before committing a booking. */
export function isRangeOpen(
  settings: Settings,
  iso: ISODate,
  startHour: number,
  hours: number,
  bookings: Booking[],
  blocks: Block[],
  now?: Date,
) {
  const slots = slotsFor(settings, iso, bookings, blocks, now);
  return maxDurationFrom({ ...settings, maxHours: hours }, slots, startHour) >= hours;
}

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeRef(prefix: string) {
  let s = "";
  for (let i = 0; i < 4; i++) s += REF_ALPHABET[Math.floor(Math.random() * REF_ALPHABET.length)];
  return `${prefix}-${s}`;
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
