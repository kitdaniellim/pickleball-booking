"use client";

import { useStore, useHydrated } from "@/lib/store";
import { formatHour, formatPeso } from "@/lib/schedule";

export function Rates() {
  const hydrated = useHydrated();
  const s = useStore((st) => st.settings);

  return (
    <section className="bg-turf px-4 py-16 text-paper sm:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-display text-[clamp(2.6rem,9vw,5rem)] font-bold uppercase leading-[0.9] tracking-tight">Rates</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {hydrated ? (
            <>
              <div data-ball-anchor className="rounded-[1.25rem] bg-turf-deep p-6">
                <p className="font-display text-xl font-semibold uppercase tracking-wide text-paper/80">Off-peak</p>
                <p className="mt-1 font-display text-6xl font-bold leading-none">
                  {formatPeso(s.offPeakRate)}
                  <span className="ml-1 text-2xl font-semibold text-paper/70">/ hour</span>
                </p>
                <p className="mt-3 text-paper/80">
                  Weekdays, {formatHour(s.openHour)} to {formatHour(s.peakStart)}.
                </p>
              </div>
              <div data-ball-anchor className="rounded-[1.25rem] bg-ink p-6">
                <p className="font-display text-xl font-semibold uppercase tracking-wide text-optic">Peak</p>
                <p className="mt-1 font-display text-6xl font-bold leading-none">
                  {formatPeso(s.peakRate)}
                  <span className="ml-1 text-2xl font-semibold text-paper/70">/ hour</span>
                </p>
                <p className="mt-3 text-paper/80">
                  Weekdays, {formatHour(s.peakStart)} to {formatHour(s.closeHour)}. All day on weekends.
                </p>
              </div>
            </>
          ) : (
            <>
              <div data-ball-anchor className="h-[10.5rem] animate-pulse rounded-[1.25rem] bg-turf-deep" />
              <div data-ball-anchor className="h-[10.5rem] animate-pulse rounded-[1.25rem] bg-ink" />
            </>
          )}
        </div>
        <p className="mt-5 text-paper/80">
          {hydrated
            ? `Open ${formatHour(s.openHour)} to ${formatHour(s.closeHour)}, up to ${s.maxHours} hours per booking.`
            : " "}
        </p>
      </div>
    </section>
  );
}
