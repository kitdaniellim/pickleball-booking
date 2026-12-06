"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { brand } from "@/lib/brand";
import { useHydrated, useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";
import { LinkButton, Button } from "@/components/ui/Button";
import { BookingCard } from "./BookingCard";
import { startDateOf } from "./dates";
import { useLiveNow } from "./hooks";
import { phoneDigits } from "./phone";

const startMs = (b: Booking) => startDateOf(b.date, b.startHour).getTime();

function Skeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading bookings">
      {[0, 1].map((i) => (
        <div key={i} className="h-[188px] animate-pulse rounded-[1.25rem] bg-paper-2" />
      ))}
    </div>
  );
}

function normRef(raw: string) {
  const s = raw.trim().toUpperCase().replace(/\s+/g, "");
  return s.includes("-") || !s ? s : `${brand.refPrefix}-${s}`;
}

function Finder({ now }: { now: Date }) {
  const bookings = useStore((s) => s.bookings);
  const cancelBooking = useStore((s) => s.cancelBooking);
  const [ref, setRef] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<{ id: string } | "none" | null>(null);
  const found = result && result !== "none" ? bookings.find((b) => b.id === result.id) : null;

  const find = (e: React.FormEvent) => {
    e.preventDefault();
    const r = normRef(ref);
    const p = phoneDigits(phone);
    const hit = bookings.find((b) => b.ref === r && phoneDigits(b.phone) === p);
    setResult(hit ? { id: hit.id } : "none");
  };

  const input =
    "min-h-12 w-full rounded-xl bg-white px-4 text-base ring-1 ring-inset ring-line outline-none placeholder:text-muted/60 focus:ring-2 focus:ring-ink";

  return (
    <section aria-label="Find a booking" className="rounded-[1.5rem] bg-paper-2 p-4 sm:p-5">
      <p className="mb-3 text-[15px] font-semibold">Find a booking by reference</p>
      <form onSubmit={find} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <label className="sr-only" htmlFor="f-ref">
          Reference
        </label>
        <input id="f-ref" value={ref} onChange={(e) => (setRef(e.target.value), setResult(null))} placeholder={`${brand.refPrefix}-7Q4M`} autoCapitalize="characters" autoComplete="off" className={`${input} uppercase placeholder:normal-case`} />
        <label className="sr-only" htmlFor="f-phone">
          Mobile number used to book
        </label>
        <input id="f-phone" value={phone} onChange={(e) => (setPhone(e.target.value), setResult(null))} inputMode="numeric" type="tel" placeholder="Mobile number used" className={input} />
        <Button type="submit" variant="dark" disabled={!ref.trim() || !phone.trim()}>
          <Search className="size-4" aria-hidden />
          Find
        </Button>
      </form>
      <div className="mt-3 min-h-5 text-sm" aria-live="polite">
        {result === "none" && <p className="text-danger">No booking matches that reference and number. Check both and try again.</p>}
      </div>
      {found && (
        <ul className="mt-2">
          <BookingCard booking={found} now={now} onCancel={cancelBooking} />
        </ul>
      )}
    </section>
  );
}

export function MyBookings() {
  const hydrated = useHydrated();
  const bookings = useStore((s) => s.bookings);
  const cancelBooking = useStore((s) => s.cancelBooking);
  const [now] = useLiveNow();

  const { upcoming, past } = useMemo(() => {
    const mine = bookings.filter((b) => b.mine);
    const t = now.getTime();
    const isUp = (b: Booking) => b.status === "confirmed" && startMs(b) + b.hours * 3600_000 > t;
    return {
      upcoming: mine.filter(isUp).sort((a, b) => startMs(a) - startMs(b)),
      past: mine.filter((b) => !isUp(b)).sort((a, b) => startMs(b) - startMs(a)),
    };
  }, [bookings, now]);

  return (
    <main className="mx-auto max-w-2xl space-y-8 px-4 pb-16 pt-24">
      {!hydrated ? (
        <Skeleton />
      ) : upcoming.length + past.length === 0 ? (
        <div className="rounded-[1.5rem] bg-white px-6 py-10 text-center ring-1 ring-line">
          <p className="font-display text-4xl font-bold uppercase leading-none">Nothing booked yet</p>
          <p className="mx-auto mt-3 max-w-xs text-muted">Bookings you make on this phone show up here.</p>
          <LinkButton href="/book" size="lg" className="mt-6">
            Book the court
          </LinkButton>
        </div>
      ) : (
        <>
          <section aria-label="Upcoming bookings">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Upcoming</p>
            {upcoming.length ? (
              <ul className="space-y-3">
                {upcoming.map((b) => (
                  <BookingCard key={b.id} booking={b} now={now} onCancel={cancelBooking} />
                ))}
              </ul>
            ) : (
              <div className="flex items-center justify-between gap-4 rounded-[1.25rem] bg-white p-4 ring-1 ring-line">
                <p className="text-muted">No upcoming bookings.</p>
                <LinkButton href="/book">Book</LinkButton>
              </div>
            )}
          </section>
          {past.length > 0 && (
            <section aria-label="Past bookings">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Past</p>
              <ul className="space-y-3">
                {past.map((b) => (
                  <BookingCard key={b.id} booking={b} now={now} onCancel={cancelBooking} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {hydrated && <Finder now={now} />}
    </main>
  );
}
