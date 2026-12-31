"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { formatPeso } from "@/lib/schedule";
import { nextOpen, shortHour } from "@/lib/next-open";
import { useHydrated, useStore } from "@/lib/store";

/**
 * The page's one booking button. It names the soonest open hour and its price, and lands on the booking
 * page with that hour already picked. Same size before and after the schedule loads, so nothing moves.
 */
export function BookNext({ className = "" }: { className?: string }) {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings);
  const blocks = useStore((s) => s.blocks);
  const slot = useMemo(() => (hydrated ? nextOpen(settings, bookings, blocks) : null), [hydrated, settings, bookings, blocks]);

  return (
    <Link
      href={slot ? `/book?date=${slot.iso}&start=${slot.hour}` : "/book"}
      className={`group inline-flex min-h-14 w-[18.5rem] max-w-full items-center gap-3 rounded-[1.75rem] bg-optic py-1 pl-6 pr-2 text-lg font-semibold text-ink transition-[background-color,transform] duration-200 hover:bg-optic-deep active:scale-[0.96] ${className}`}
    >
      {/* with large text the price drops under the label instead of pushing the arrow off the edge */}
      <span className={`flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 leading-tight transition-opacity duration-200 ${hydrated ? "opacity-100" : "opacity-0"}`}>
        <span>
          {slot ? (
            <>
              Book {slot.day === "Today" || slot.day === "Tomorrow" ? slot.day.toLowerCase() : slot.day}, {shortHour(slot.hour)}
            </>
          ) : (
            "See the schedule"
          )}
        </span>
        {slot && <span className="font-medium tabular-nums">{formatPeso(slot.price)}</span>}
      </span>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-optic transition-transform duration-200 ease-[var(--ease-out-quint)] group-hover:translate-x-0.5">
        <ArrowRight className="size-5" aria-hidden />
      </span>
    </Link>
  );
}
