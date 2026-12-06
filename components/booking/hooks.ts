"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useStore } from "@/lib/store";

const STORE_KEY = "dink-yard-v1";

/** Current time, refreshed every 30s and whenever another tab writes the store (so slots stay live). */
export function useLiveNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 30_000);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== STORE_KEY) return;
      void useStore.persist.rehydrate();
      setNow(new Date());
    };
    window.addEventListener("storage", onStorage);
    return () => {
      clearInterval(tick);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return [now, () => setNow(new Date())] as const;
}

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const usePrefersReducedMotion = () => useMediaQuery("(prefers-reduced-motion: reduce)");
