"use client";

import { formatPeso } from "@/lib/schedule";
import { useHydrated, useStore, DEFAULT_SETTINGS } from "@/lib/store";

/** Lowest hourly rate, from the owner's settings once they load. */
export function FromPrice() {
  const hydrated = useHydrated();
  const s = useStore((st) => st.settings);
  const { offPeakRate, peakRate } = hydrated ? s : DEFAULT_SETTINGS;
  return <span className="tabular-nums">{formatPeso(Math.min(offPeakRate, peakRate))}</span>;
}
