import { format } from "date-fns";
import { addDays, clubNow, formatHour, fromISODate, slotsFor, todayISO } from "./schedule";
import type { Block, Booking, ISODate, Settings } from "./types";

export interface OpenSlot {
  iso: ISODate;
  hour: number;
  price: number;
  /** "Today", "Tomorrow" or "Fri 1 Jan" */
  day: string;
}

export function dayLabel(iso: ISODate, today: ISODate = todayISO()): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, 1)) return "Tomorrow";
  return format(fromISODate(iso), "EEE d MMM");
}

/** 17 -> "5 PM": short form for buttons and grids, where every slot is on the hour. */
export const shortHour = (h: number) => formatHour(h).replace(":00", "");

/** The soonest bookable hour in the booking window, or null when it is full. */
export function nextOpen(settings: Settings, bookings: Booking[], blocks: Block[]): OpenSlot | null {
  const now = clubNow();
  const today = todayISO();
  for (let d = 0; d < settings.bookingWindowDays; d++) {
    const iso = addDays(today, d);
    const s = slotsFor(settings, iso, bookings, blocks, now).find((x) => x.state === "open");
    if (s) return { iso, hour: s.hour, price: s.price, day: dayLabel(iso, today) };
  }
  return null;
}
