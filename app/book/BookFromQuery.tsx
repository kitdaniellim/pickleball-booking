"use client";

import { useSearchParams } from "next/navigation";
import { BookingFlow } from "@/components/booking/BookingFlow";

/** Reads ?date=YYYY-MM-DD&start=H in the browser, so /book can be a static page (GitHub Pages). */
export function BookFromQuery() {
  const sp = useSearchParams();
  const rawDate = sp.get("date");
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined;
  const startNum = Number(sp.get("start") ?? NaN);
  const start = Number.isInteger(startNum) ? startNum : undefined;
  // Initial values only: BookingFlow rewrites the URL itself as you pick, so it must not remount on those changes.
  return <BookingFlow initialDate={date} initialStart={start} />;
}
