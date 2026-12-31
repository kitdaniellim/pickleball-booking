"use client";

import { useSyncExternalStore } from "react";
import { clubNow } from "@/lib/schedule";

const subscribe = (cb: () => void) => {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
};
const read = () => {
  const h = clubNow().getHours();
  return h >= 18 || h < 6;
};

/** True after dark at the court (sunset in Cebu stays within 5:25 to 6:15 PM all year). */
export const useClubNight = () => useSyncExternalStore(subscribe, read, () => false);
