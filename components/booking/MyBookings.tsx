"use client";

import { useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { brand } from "@/lib/brand";
import { useHydrated, useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";
import { LinkButton, Button } from "@/components/ui/Button";
import { ToastProvider, useToast } from "@/components/ui/Toast";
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
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!s) return "";
  const rest = s.length > 4 && s.startsWith(brand.refPrefix) ? s.slice(brand.refPrefix.length) : s;
  return `${brand.refPrefix}-${rest}`;
}

type Cancel = (id: string, byKeyboard: boolean) => void;

const field = "min-h-12 w-full rounded-xl bg-white px-4 text-base ring-1 ring-inset ring-line outline-none placeholder:text-muted/70 focus:ring-2 focus:ring-ink";

function Finder({ now, onCancel }: { now: Date; onCancel: Cancel }) {
  const bookings = useStore((s) => s.bookings);
  const [ref, setRef] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<{ id: string } | "none" | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const found = result && result !== "none" ? bookings.find((b) => b.id === result.id) : null;

  const find = (e: React.FormEvent) => {
    e.preventDefault();
    const r = normRef(ref);
    const p = phoneDigits(phone);
    const hit = bookings.find((b) => b.ref === r && phoneDigits(b.phone) === p);
    setResult(hit ? { id: hit.id } : "none");
  };

  const cancel: Cancel = (id, byKeyboard) => {
    onCancel(id, byKeyboard);
    // the button is gone: stay on the card
    if (!byKeyboard) list.current?.querySelector<HTMLElement>("article")?.focus({ preventScroll: true });
  };

  return (
    <section aria-labelledby="h-find" className="rounded-[1.5rem] bg-paper-2 p-4 sm:p-5">
      <h2 id="h-find" className="mb-3 text-[15px] font-semibold">
        Find a booking
      </h2>
      <form onSubmit={find} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className="mb-1.5 block text-sm font-semibold" htmlFor="f-ref">
            Reference
          </label>
          <input id="f-ref" value={ref} onChange={(e) => (setRef(e.target.value), setResult(null))} placeholder={`${brand.refPrefix}-7Q4M`} autoCapitalize="characters" autoComplete="off" aria-describedby="f-msg" className={`${field} uppercase`} />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold" htmlFor="f-phone">
            Mobile number
          </label>
          <input id="f-phone" value={phone} onChange={(e) => (setPhone(e.target.value), setResult(null))} inputMode="tel" type="tel" autoComplete="tel" aria-describedby="f-msg" className={field} />
        </div>
        <Button type="submit" variant="dark" disabled={!ref.trim() || !phone.trim()} className="min-h-12">
          <Search className="size-4" aria-hidden />
          Find
        </Button>
      </form>
      <p id="f-msg" aria-live="polite" className={result === "none" ? "mt-3 text-sm text-[#9c2f1f]" : ""}>
        {result === "none" ? "No match. Check the reference and number." : ""}
      </p>
      <div ref={list} className={found ? "mt-3" : ""}>
        {found && <BookingCard booking={found} now={now} onCancel={cancel} />}
      </div>
    </section>
  );
}

const FOLD_MS = 300;
/** the cancelled card stays put this long, so a second tap can't land on the next one */
const HOLD_MS = 400;
const PRESS_LOCK_MS = 750;
const heading = "mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted";

function focusLater(selector: string) {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());
}

export function MyBookings() {
  return (
    <ToastProvider>
      <Bookings />
    </ToastProvider>
  );
}

function Bookings() {
  const hydrated = useHydrated();
  const bookings = useStore((s) => s.bookings);
  const cancelBooking = useStore((s) => s.cancelBooking);
  const restoreBooking = useStore((s) => s.restoreBooking);
  const toast = useToast();
  const [now] = useLiveNow();
  /** just cancelled: stays in Upcoming while it folds away */
  const [leaving, setLeaving] = useState<string[]>([]);
  const [folding, setFolding] = useState<string[]>([]);
  const lockedUntil = useRef(0);
  /** just restored: unfolds back in */
  const [returned, setReturned] = useState<string[]>([]);
  const upcomingRef = useRef<HTMLHeadingElement>(null);
  const folds = useRef<Record<string, number>>({});

  const { upcoming, cancelled, past } = useMemo(() => {
    const mine = bookings.filter((b) => b.mine);
    const t = now.getTime();
    const isUp = (b: Booking) => leaving.includes(b.id) || (b.status === "confirmed" && startMs(b) + b.hours * 3600_000 > t);
    return {
      upcoming: mine.filter(isUp).sort((a, b) => startMs(a) - startMs(b)),
      cancelled: mine.filter((b) => !isUp(b) && b.status === "cancelled").sort((a, b) => startMs(b) - startMs(a)),
      past: mine.filter((b) => !isUp(b) && b.status !== "cancelled").sort((a, b) => startMs(b) - startMs(a)),
    };
  }, [bookings, now, leaving]);

  const stay = (id: string) => {
    window.clearTimeout(folds.current[id]);
    setLeaving((l) => l.filter((x) => x !== id));
    setFolding((l) => l.filter((x) => x !== id));
  };

  const undo = (id: string) => {
    // leave the toast before it is removed, so its clock isn't left paused
    (document.activeElement as HTMLElement | null)?.blur();
    if (!restoreBooking(id)) {
      toast("That time was just taken", "error");
      upcomingRef.current?.focus({ preventScroll: true });
      return;
    }
    stay(id);
    setReturned((r) => [...r, id]);
    focusLater(`[data-booking="${id}"]`);
  };

  const cancel: Cancel = (id, byKeyboard) => {
    // a double tap must not reach the next booking's button
    if (performance.now() < lockedUntil.current) return;
    lockedUntil.current = performance.now() + PRESS_LOCK_MS;
    cancelBooking(id);
    setLeaving((l) => [...l, id]);
    folds.current[id] = window.setTimeout(() => {
      setFolding((l) => [...l, id]);
      // the toast waits too: its Undo must not sit under a second tap
      toast("Booking cancelled", { action: { label: "Undo", onClick: () => undo(id) } });
      // keyboard goes straight to Undo
      if (byKeyboard) focusLater(".ui-toast button");
      folds.current[id] = window.setTimeout(() => stay(id), FOLD_MS);
    }, HOLD_MS);
    // a tap lands on the list that is about to lose the card
    if (!byKeyboard) upcomingRef.current?.focus({ preventScroll: true });
  };

  return (
    <main id="main" className="mx-auto max-w-2xl space-y-8 px-4 pb-24 pt-24">
      <h1 className="sr-only">My bookings</h1>
      {!hydrated ? (
        <Skeleton />
      ) : upcoming.length + cancelled.length + past.length === 0 ? (
        <div className="rounded-[1.5rem] bg-white px-6 py-10 text-center ring-1 ring-line">
          <h2 className="font-display text-4xl font-bold uppercase leading-none">Nothing booked yet</h2>
          <LinkButton href="/book" className="mt-6 min-h-12 px-7">
            Book the court
          </LinkButton>
        </div>
      ) : (
        <>
          <section aria-labelledby="h-up">
            <h2 id="h-up" ref={upcomingRef} tabIndex={-1} className={heading}>
              Upcoming
            </h2>
            {upcoming.length ? (
              <ul className="-mb-3">
                {upcoming.map((b) => {
                  const gone = folding.includes(b.id);
                  return (
                    <li
                      key={b.id}
                      inert={leaving.includes(b.id)}
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-out-quint)] ${
                        gone ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
                      } ${returned.includes(b.id) ? "starting:grid-rows-[0fr] starting:opacity-0" : ""}`}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <div className="pb-3">
                          <BookingCard booking={b} now={now} onCancel={cancel} leaving={leaving.includes(b.id)} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex items-center justify-between gap-4 rounded-[1.25rem] bg-white p-4 ring-1 ring-line">
                <p className="text-muted">No upcoming bookings</p>
                <LinkButton href="/book">Book</LinkButton>
              </div>
            )}
          </section>
          {(
            [
              ["cancelled", "Cancelled", cancelled],
              ["past", "Past", past],
            ] as const
          ).map(
            ([key, title, list]) =>
              list.length > 0 && (
                <section key={key} aria-labelledby={`h-${key}`}>
                  <h2 id={`h-${key}`} className={heading}>
                    {title}
                  </h2>
                  <ul className="space-y-3">
                    {list.map((b) => (
                      <li key={b.id}>
                        <BookingCard booking={b} now={now} onCancel={cancel} />
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
        </>
      )}
      {hydrated && <Finder now={now} onCancel={cancel} />}
    </main>
  );
}
