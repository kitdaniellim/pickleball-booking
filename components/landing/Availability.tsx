"use client";

import Link from "next/link";
import { useMemo } from "react";
import { format } from "date-fns";
import { useStore, useHydrated } from "@/lib/store";
import { addDays, clubNow, formatHour, formatPeso, fromISODate, slotsFor, todayISO } from "@/lib/schedule";

interface Pick {
  iso: string;
  hour: number;
  price: number;
  label: string;
}

const COUNT = 6;

export function Availability() {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings);
  const blocks = useStore((s) => s.blocks);

  const picks = useMemo<Pick[]>(() => {
    if (!hydrated) return [];
    const now = clubNow();
    const start = todayISO();
    const out: Pick[] = [];
    const days = Math.min(settings.bookingWindowDays, 14);
    for (let d = 0; d <= days && out.length < COUNT; d++) {
      const iso = addDays(start, d);
      for (const sl of slotsFor(settings, iso, bookings, blocks, now)) {
        if (sl.state !== "open") continue;
        const label = d === 0 ? "Today" : d === 1 ? "Tomorrow" : format(fromISODate(iso), "EEE d MMM");
        out.push({ iso, hour: sl.hour, price: sl.price, label });
        if (out.length >= COUNT) break;
      }
    }
    return out;
  }, [hydrated, settings, bookings, blocks]);

  return (
    <section className="bg-ink px-4 py-16 text-paper sm:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-display text-[clamp(2.6rem,9vw,5rem)] font-bold uppercase leading-[0.9] tracking-tight">Next open slots</h2>
        <div data-ball-anchor className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {!hydrated &&
            Array.from({ length: COUNT }).map((_, i) => <div key={i} className="h-[5.5rem] animate-pulse rounded-2xl bg-ink-2" />)}
          {hydrated &&
            picks.map((p) => (
              <Link
                key={`${p.iso}-${p.hour}`}
                href={`/book?date=${p.iso}&start=${p.hour}`}
                className="flex min-h-[5.5rem] flex-col justify-between rounded-2xl bg-paper p-4 text-ink transition-[background-color,transform] duration-200 hover:bg-optic active:scale-[0.98]"
              >
                <span className="text-sm font-medium text-muted">{p.label}</span>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-2xl font-bold uppercase leading-none">{formatHour(p.hour)}</span>
                  <span className="text-sm font-semibold">{formatPeso(p.price)}</span>
                </span>
              </Link>
            ))}
          {hydrated && picks.length === 0 && <p className="col-span-full text-paper/75">Nothing open in the next two weeks.</p>}
        </div>
        <div className="mt-6">
          <Link href="/book" className="inline-flex min-h-11 items-center font-semibold text-optic underline-offset-4 hover:underline">
            See the full schedule
          </Link>
        </div>
      </div>
    </section>
  );
}
