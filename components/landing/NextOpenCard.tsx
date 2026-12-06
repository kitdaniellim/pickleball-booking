"use client";

import Link from "next/link";
import { useMemo } from "react";
import { format } from "date-fns";
import { useStore, useHydrated } from "@/lib/store";
import type { Block, Booking, Settings } from "@/lib/types";
import { addDays, clubNow, formatHour, formatPeso, fromISODate, slotsFor, todayISO } from "@/lib/schedule";

interface Pick {
  iso: string;
  hour: number;
  price: number;
  label: string;
}

const CARD = "flex min-h-[5.5rem] w-full items-center justify-between gap-4 rounded-2xl bg-paper p-4 text-ink shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]";

function findNext(settings: Settings, bookings: Booking[], blocks: Block[]): Pick | null {
  const now = clubNow();
  const start = todayISO();
  for (let d = 0; d <= settings.bookingWindowDays; d++) {
    const iso = addDays(start, d);
    const sl = slotsFor(settings, iso, bookings, blocks, now).find((x) => x.state === "open");
    if (sl) {
      const label = d === 0 ? "Today" : d === 1 ? "Tomorrow" : format(fromISODate(iso), "EEE d MMM");
      return { iso, hour: sl.hour, price: sl.price, label };
    }
  }
  return null;
}

/** Hero card: the soonest open slot in the booking window, one tap to book it. */
export function NextOpenCard({ className = "" }: { className?: string }) {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings);
  const blocks = useStore((s) => s.blocks);

  const pick = useMemo(() => (hydrated ? findNext(settings, bookings, blocks) : null), [hydrated, settings, bookings, blocks]);

  if (!hydrated) {
    return (
      <div className={`${CARD} ${className}`} aria-hidden>
        <div className="flex-1 space-y-2">
          <div className="h-3 w-20 animate-pulse rounded bg-ink/10" />
          <div className="h-6 w-44 max-w-full animate-pulse rounded bg-ink/10" />
        </div>
        <div className="h-11 w-24 animate-pulse rounded-full bg-ink/10" />
      </div>
    );
  }

  const btn =
    "inline-flex min-h-11 shrink-0 items-center rounded-full bg-optic px-5 font-semibold text-ink transition-[background-color,transform] duration-200 hover:bg-optic-deep active:scale-[0.97]";

  if (!pick) {
    return (
      <div className={`${CARD} ${className}`}>
        <p className="font-display text-2xl font-bold uppercase leading-none">Fully booked this week</p>
        <Link href="/book" className={btn}>
          See schedule
        </Link>
      </div>
    );
  }

  return (
    <div className={`${CARD} ${className}`}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted">Next open</p>
        <p className="mt-1 font-display text-2xl font-bold uppercase leading-none">
          {pick.label} {formatHour(pick.hour)}
        </p>
        <p className="mt-1 text-sm font-semibold">{formatPeso(pick.price)} / hr</p>
      </div>
      <Link href={`/book?date=${pick.iso}&start=${pick.hour}`} className={btn}>
        Book it
      </Link>
    </div>
  );
}
