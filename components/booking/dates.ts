import { fromISODate } from "@/lib/schedule";
import type { ISODate } from "@/lib/types";

export const longDate = (iso: ISODate) =>
  fromISODate(iso).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" });

export const shortDate = (iso: ISODate) =>
  fromISODate(iso).toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" });

export const weekdayShort = (iso: ISODate) => fromISODate(iso).toLocaleDateString("en-PH", { weekday: "short" });
export const monthShort = (iso: ISODate) => fromISODate(iso).toLocaleDateString("en-PH", { month: "short" });
export const monthLong = (iso: ISODate) => fromISODate(iso).toLocaleDateString("en-PH", { month: "long", year: "numeric" });
export const dayNum = (iso: ISODate) => fromISODate(iso).getDate();

/** Local Date for a booking's start (hour on its day). */
export const startDateOf = (iso: ISODate, hour: number) => {
  const d = fromISODate(iso);
  d.setHours(hour, 0, 0, 0);
  return d;
};
