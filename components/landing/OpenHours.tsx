"use client";

import { shortHour } from "@/lib/next-open";
import { DEFAULT_SETTINGS, useHydrated, useStore } from "@/lib/store";

/** "6 AM to 10 PM", from the owner's settings. */
export function OpenHours() {
  const hydrated = useHydrated();
  const s = useStore((st) => st.settings);
  const { openHour, closeHour } = hydrated ? s : DEFAULT_SETTINGS;
  return (
    <span>
      {shortHour(openHour)} to {shortHour(closeHour)}
    </span>
  );
}
