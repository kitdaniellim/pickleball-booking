import type { Metadata } from "next";
import { SiteNav } from "@/components/site/SiteNav";
import { BookingFlow } from "@/components/booking/BookingFlow";

export const metadata: Metadata = { title: "Book the court" };

export default async function BookPage({ searchParams }: { searchParams: Promise<{ date?: string | string[]; start?: string | string[] }> }) {
  const sp = await searchParams;
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;
  const startNum = typeof sp.start === "string" ? Number(sp.start) : NaN;
  const start = Number.isInteger(startNum) ? startNum : undefined;
  return (
    <>
      <SiteNav />
      <BookingFlow initialDate={date} initialStart={start} />
    </>
  );
}
