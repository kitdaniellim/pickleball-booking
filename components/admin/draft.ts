"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { useStore } from "@/lib/store";
import type { Settings } from "@/lib/types";

/**
 * The unsaved Settings form, held outside the page so it survives moving between admin pages.
 * It remembers which saved values it was started from: if those change (another tab saved), it is dropped.
 */
export type Key = keyof Settings;
export type Draft = Record<Key, string>;

/** Page order: the first error here is the first one seen. */
export const ORDER: Key[] = [
  "courtName", "openHour", "closeHour", "offPeakRate", "peakRate", "peakStart", "peakEnd",
  "maxHours", "bookingWindowDays", "maxPlayers", "maxActivePerPhone",
];

export const toDraft = (s: Settings) => Object.fromEntries(ORDER.map((k) => [k, String(s[k])])) as Draft;

const useHeld = create<{ held: { values: Draft; base: string } | null }>(() => ({ held: null }));

export const clearDraft = () => useHeld.setState({ held: null });

export function useSettingsDraft() {
  const settings = useStore((s) => s.settings);
  const held = useHeld((s) => s.held);
  const saved = toDraft(settings);
  const base = JSON.stringify(saved);
  const stale = !!held && held.base !== base;

  useEffect(() => {
    if (stale) clearDraft();
  }, [stale]);

  const values = held && !stale ? held.values : saved;
  const dirty = ORDER.some((k) => values[k] !== saved[k]);

  const set = (k: Key, v: string) => {
    const next = { ...values, [k]: v };
    useHeld.setState({ held: ORDER.some((key) => next[key] !== saved[key]) ? { values: next, base } : null });
  };

  return { values, dirty, set };
}
