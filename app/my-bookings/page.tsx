import type { Metadata } from "next";
import { MyBookings } from "@/components/booking/MyBookings";
import { SiteNav } from "@/components/site/SiteNav";

export const metadata: Metadata = { title: "My bookings" };

export default function MyBookingsPage() {
  return (
    <>
      <SiteNav />
      <MyBookings />
    </>
  );
}
