"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addDays, formatHour, maxDurationFrom, priceFor, rateFor, slotsFor, todayISO, isPeak } from "@/lib/schedule";
import { phoneKey, useHydrated, useStore } from "@/lib/store";
import type { Booking, ISODate, Slot } from "@/lib/types";
import { DateStrip, type DayInfo } from "./DateStrip";
import { TimeGrid, type Selection } from "./TimeGrid";
import { DetailsForm, type Details } from "./DetailsForm";
import { SummaryBar, SummaryCard, type BreakdownLine, type Phase } from "./Summary";
import { CourtSheet } from "./CourtSheet";
import { Ticket, type Entrance } from "./Ticket";
import { longDate, startDateOf } from "./dates";
import { phoneDigits, phoneError } from "./phone";
import { useLiveNow, useMediaQuery } from "./hooks";

const CONTACT_KEY = "dink-yard-contact";
/** Half-filled form, so a reload (a phone dropping the tab during a call) loses nothing. */
const DRAFT_KEY = "dink-yard-draft";
const WORKING_MS = 420;
const TICK_MS = 300;

/* The dark summary grows into the ticket. Neither face is stretched: each keeps its own shape and the
   moving navy block clips them, so the old words leave early and the ticket is uncovered top down. */
const MOTION = `
::view-transition-group(dy-summary){animation-duration:450ms;animation-timing-function:cubic-bezier(.22,1,.36,1);overflow:clip;border-radius:1.75rem;background:#0c1a2b}
::view-transition-old(dy-summary),::view-transition-new(dy-summary){width:100%;height:auto;mix-blend-mode:normal}
::view-transition-old(dy-summary){animation:dy-out 140ms ease-out both}
::view-transition-new(dy-summary){animation:dy-in 240ms 100ms ease-out both}
@keyframes dy-out{to{opacity:0}}
@keyframes dy-in{from{opacity:0}}
.dy-tick{stroke-dasharray:1;animation:dy-tick 220ms 40ms cubic-bezier(.22,1,.36,1) both}
@keyframes dy-tick{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
`;

/** ?date=&start=&hours= follow the picks; ?ref= means "this ticket is open", so Back and Forward bring it back. */
function setQuery(patch: Record<string, string | null>) {
  const u = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  window.history.replaceState(null, "", u);
}

function readContact(): { name: string; phone: string } {
  try {
    const raw = localStorage.getItem(CONTACT_KEY);
    if (raw) {
      const v = JSON.parse(raw) as { name?: string; phone?: string };
      return { name: v.name ?? "", phone: v.phone ?? "" };
    }
  } catch {}
  return { name: "", phone: "" };
}

function readDraft(): Partial<Details> {
  try {
    return (JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as Partial<Details>) ?? {};
  } catch {
    return {};
  }
}

function SectionLabel({ n, children, aside }: { n: number; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2.5 text-sm font-bold uppercase tracking-[0.14em]">
        <span className="flex size-6 items-center justify-center rounded-full bg-ink font-display text-[15px] tracking-normal text-optic">{n}</span>
        {children}
      </h2>
      {aside}
    </div>
  );
}

function Skeleton() {
  return (
    <main id="main" className="mx-auto max-w-6xl px-4 pb-40 pt-24" aria-busy="true">
      <h1 className="sr-only">Book the court</h1>
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-[98px] w-[78px] shrink-0 animate-pulse rounded-2xl bg-paper-2" />
        ))}
      </div>
      <div className="mt-10 grid grid-cols-3 gap-1.5 min-[360px]:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-xl bg-paper-2" />
        ))}
      </div>
    </main>
  );
}

interface FlowProps {
  initialDate?: string;
  initialStart?: number;
  initialHours?: number;
  ticketRef?: string;
}

export function BookingFlow(props: FlowProps) {
  const hydrated = useHydrated();
  if (!hydrated) return <Skeleton />;
  return <Flow {...props} />;
}

function Flow({ initialDate, initialStart, initialHours, ticketRef }: FlowProps) {
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings);
  const blocks = useStore((s) => s.blocks);
  const createBooking = useStore((s) => s.createBooking);
  const [now, refreshNow] = useLiveNow();
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  const today = todayISO();
  const tomorrow = addDays(today, 1);

  const days: DayInfo[] = useMemo(
    () =>
      Array.from({ length: settings.bookingWindowDays }, (_, i) => {
        const iso = addDays(today, i);
        const slots = slotsFor(settings, iso, bookings, blocks, now);
        return { iso, open: slots.filter((s) => s.state === "open").length, total: slots.length };
      }),
    [settings, bookings, blocks, now, today],
  );

  const [date, setDate] = useState<ISODate>(() => {
    if (initialDate && days.some((d) => d.iso === initialDate)) return initialDate;
    return (days.find((d) => d.open > 0) ?? days[0]).iso;
  });
  const [sel, setSel] = useState<Selection | null>(() => {
    if (initialStart === undefined || !initialDate) return null;
    const slot = slotsFor(settings, initialDate, bookings, blocks, now).find((s) => s.hour === initialStart);
    // a time taken since is kept, so the page can say which one went
    if (!slot || slot.state === "past") return null;
    return { start: initialStart, hours: Math.min(Math.max(initialHours ?? 1, 1), settings.maxHours) };
  });

  const [details, setDetails] = useState<Details>(() => ({ ...readContact(), players: 2, notes: "", ...readDraft() }));
  const [touched, setTouched] = useState({ name: false, phone: false });
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  /** the day as it was when Confirm was pressed, so our own booking doesn't empty the form mid-way */
  const [held, setHeld] = useState<Slot[] | null>(null);
  const [done, setDone] = useState<{ id: string; entrance: Entrance } | null>(() => {
    const b = ticketRef ? bookings.find((x) => x.mine && x.ref === ticketRef && x.status === "confirmed") : undefined;
    return b ? { id: b.id, entrance: "none" } : null;
  });
  const [morphing, setMorphing] = useState(false);
  const [courtOpen, setCourtOpen] = useState(false);

  // the nav's "Book" drops ?ref while this page stays mounted: start over
  const [seenRef, setSeenRef] = useState(ticketRef);
  if (seenRef !== ticketRef) {
    setSeenRef(ticketRef);
    if (!ticketRef && done) {
      setDone(null);
      setSel(null);
      setShowErrors(false);
    }
  }

  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const nudge = useRef(0);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Bring something into the part of the screen the nav and the bar leave free. */
  const bringIntoView = (el: HTMLElement, middle: boolean, jump = false) => {
    const box = el.getBoundingClientRect();
    const top = 80;
    const bar = window.matchMedia("(min-width: 1024px)").matches ? 0 : (surfaceRef.current?.offsetHeight ?? 0);
    const bottom = window.innerHeight - bar - 8;
    if (!middle && box.top >= top && box.bottom <= bottom) return;
    const by = middle ? box.top + box.height / 2 - (top + bottom) / 2 : box.top < top ? box.top - top : box.bottom - bottom;
    const still = jump || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top: by, behavior: still ? "instant" : "smooth" });
  };
  const showSlot = (hour: number, arriving = false) => {
    const tile = document.querySelector<HTMLElement>(`[data-hour="${hour}"]`);
    if (tile) bringIntoView(tile, arriving, arriving);
  };

  // a link (or a reload) with a time in it lands on that time
  useEffect(() => {
    if (ticketRef || initialStart === undefined) return;
    const t = window.setTimeout(() => showSlot(initialStart, true), 80);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- arrival only
  }, []);

  const liveSlots = useMemo(() => slotsFor(settings, date, bookings, blocks, now), [settings, date, bookings, blocks, now]);
  const slots = held ?? liveSlots;

  /** Selection re-validated against live data (another tab may have taken the slot). */
  const effective: Selection | null = useMemo(() => {
    if (!sel) return null;
    const avail = maxDurationFrom(settings, slots, sel.start);
    if (avail === 0) return null;
    return { start: sel.start, hours: Math.min(sel.hours, avail) };
  }, [sel, slots, settings]);

  /** Say which hour went, when someone else took part of what was picked. */
  const lost = sel && (effective?.hours ?? 0) < sel.hours ? slots.find((s) => s.hour === sel.start + (effective?.hours ?? 0)) : undefined;
  const lostMsg = lost && (lost.state === "booked" || lost.state === "blocked") ? `${formatHour(lost.hour)} was just taken.` : null;

  const available = effective ? maxDurationFrom(settings, slots, effective.start) : 0;
  const hours = effective?.hours ?? 0;
  const total = effective ? priceFor(settings, date, effective.start, effective.hours) : 0;

  const lines: BreakdownLine[] = useMemo(() => {
    if (!effective) return [];
    const out: BreakdownLine[] = [];
    for (let h = effective.start; h < effective.start + effective.hours; h++) {
      const label = isPeak(settings, date, h) ? "peak" : "off-peak";
      const last = out[out.length - 1];
      if (last && last.label === label) last.hours++;
      else out.push({ label, hours: 1, rate: rateFor(settings, date, h) });
    }
    return out;
  }, [effective, settings, date]);
  
  const rates = useMemo(() => {
    const out: { label: BreakdownLine["label"]; rate: number }[] = [];
    for (const s of slots) {
      const label = s.peak ? "peak" : "off-peak";
      if (!out.some((r) => r.label === label)) out.push({ label, rate: s.price });
    }
    return out;
  }, [slots]);

  /** upcoming bookings already on this number: said at the field, not after the last button */
  const onNumber =
    phase === "idle" && !phoneError(details.phone)
      ? bookings.filter(
          (b) => b.status === "confirmed" && phoneKey(b.phone) === phoneKey(phoneDigits(details.phone)) && startDateOf(b.date, b.startHour) > now,
        ).length
      : 0;
  const limit =
    onNumber >= settings.maxActivePerPhone ? `This number already has ${onNumber} upcoming booking${onNumber === 1 ? "" : "s"}.` : null;

  const errors = {
    name: !details.name.trim() ? "Add your name." : details.name.trim().length < 2 ? "Use at least 2 letters." : null,
    phone: phoneError(details.phone) ?? limit,
  };
  const valid = !errors.name && !errors.phone;

  const clearError = () => setError(null);

  const pickDate = useCallback(
    (iso: ISODate) => {
      if (inFlight.current) return;
      setDate(iso);
      setError(null);
      // keep the same time on the new day when it is free there
      const avail = sel ? maxDurationFrom(settings, slotsFor(settings, iso, bookings, blocks), sel.start) : 0;
      const next = sel && avail ? { start: sel.start, hours: Math.min(sel.hours, avail) } : null;
      setSel(next);
      setQuery({ date: iso, start: next && String(next.start), hours: next && String(next.hours) });
    },
    [sel, settings, bookings, blocks],
  );

  const pickHour = (h: number) => {
    if (inFlight.current) return;
    clearError();
    const cur = effective;
    let next: Selection;
    if (!cur) next = { start: h, hours: 1 };
    else if (h === cur.start && cur.hours === 1) {
      setSel(null);
      setQuery({ start: null, hours: null });
      return;
    } else if (h >= cur.start && h < cur.start + cur.hours) {
      // inside the range: trim the range to end at this slot (or restart if it is the start)
      next = h === cur.start ? { start: h, hours: 1 } : { start: cur.start, hours: h - cur.start + 1 };
    } else if (h > cur.start && maxDurationFrom(settings, slots, cur.start) >= h - cur.start + 1) {
      next = { start: cur.start, hours: h - cur.start + 1 };
    } else next = { start: h, hours: 1 };
    setSel(next);
    setQuery({ date, start: String(next.start), hours: String(next.hours) });
    // the bar rises over the bottom of the screen: don't let it cover what was just tapped
    window.clearTimeout(nudge.current);
    nudge.current = window.setTimeout(() => showSlot(h), 320);
  };

  const setHours = (n: number) => {
    if (inFlight.current) return;
    clearError();
    if (!effective) return;
    setSel({ start: effective.start, hours: n });
    setQuery({ date, start: String(effective.start), hours: String(n) });
  };

  const patchDetails = (p: Partial<Details>) => {
    clearError();
    const next = { ...details, ...p };
    setDetails(next);
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next));
    } catch {}
  };

  /** Swap the form for the ticket, growing the dark summary into it where the browser can. */
  const reveal = (id: string) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const surface = surfaceRef.current;
    const morph = !still && !!surface && typeof document.startViewTransition === "function";
    const swap = () => {
      flushSync(() => {
        setDone({ id, entrance: morph ? "morph" : still ? "none" : "rise" });
        setMorphing(morph);
        setPhase("idle");
        setHeld(null);
        setSel(null);
      });
      inFlight.current = false;
      window.scrollTo({ top: 0, behavior: "instant" });
      headingRef.current?.focus({ preventScroll: true });
    };
    if (!morph) return swap();
    surface.style.viewTransitionName = "dy-summary";
    const t = document.startViewTransition(swap);
    t.ready.catch(() => {}); // skipped (hidden tab): the swap still happens
    void t.finished.finally(() => {
      surface.style.viewTransitionName = "";
      setMorphing(false);
    });
  };

  const submit = () => {
    if (!effective || inFlight.current) return;
    inFlight.current = true;
    setPhase("working");
    setHeld(liveSlots);
    setError(null);
    timer.current = window.setTimeout(() => {
      const res = createBooking({
        date,
        startHour: effective.start,
        hours: effective.hours,
        name: details.name.trim(),
        phone: phoneDigits(details.phone),
        players: details.players,
        notes: details.notes.trim() || undefined,
      });
      if (!res.ok) {
        inFlight.current = false;
        setPhase("idle");
        setHeld(null);
        setError(res.error);
        refreshNow();
        return;
      }
      try {
        localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: details.name.trim(), phone: details.phone }));
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {}
      setPhase("done");
      setQuery({ ref: res.booking.ref, start: null, hours: null });
      timer.current = window.setTimeout(() => reveal(res.booking.id), TICK_MS);
    }, WORKING_MS);
  };

  const onAction = () => {
    if (!effective || inFlight.current) return;
    if (!valid) {
      setShowErrors(true);
      // the first one people see; focus inside the tap so phones open the keyboard
      const first = errors.name ? nameRef.current : phoneRef.current;
      first?.focus({ preventScroll: true });
      if (first) bringIntoView(first, true);
      return;
    }
    submit();
  };

  const another = () => {
    flushSync(() => {
      setDone(null);
      setSel(null);
      setShowErrors(false);
      setError(null);
    });
    setQuery({ ref: null });
    refreshNow();
    window.scrollTo({ top: 0, behavior: "instant" });
    titleRef.current?.focus({ preventScroll: true });
  };

  const booked = done ? bookings.find((b: Booking) => b.id === done.id && b.status === "confirmed") : undefined;

  if (done && booked) {
    return (
      <main id="main" className="mx-auto max-w-6xl px-4 pb-16 pt-20">
        <style>{MOTION}</style>
        <h1 className="sr-only">Book the court</h1>
        <Ticket booking={booked} courtName={settings.courtName} onAnother={another} entrance={done.entrance} morphing={morphing} headingRef={headingRef} />
      </main>
    );
  }

  const actionLabel = !effective || valid ? "Confirm booking" : "Continue";
  const summary = {
    date,
    start: effective?.start ?? null,
    hours,
    total,
    lines,
    rates,
    openHours: slots.filter((x) => x.state === "open").length,
    actionLabel,
    actionDisabled: !effective,
    phase,
    error: error ?? lostMsg,
    onAction,
    duration: { maxHours: settings.maxHours, available, value: hours, onChange: setHours },
  };

  return (
    <main id="main" className="mx-auto max-w-6xl px-4 pb-4 pt-24 lg:pb-16">
      <style>{MOTION}</style>
      <h1 ref={titleRef} tabIndex={-1} className="sr-only">
        Book the court
      </h1>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-12">
        <div className="space-y-9">
          <section aria-labelledby="s-date">
            <SectionLabel n={1} aside={<CourtSheet open={courtOpen} onOpen={() => setCourtOpen(true)} onClose={() => setCourtOpen(false)} />}>
              <span id="s-date">Date</span>
            </SectionLabel>
            <DateStrip days={days} today={today} tomorrow={tomorrow} value={date} onChange={pickDate} />
          </section>

          <section aria-labelledby="s-time">
            <SectionLabel n={2}>
              <span id="s-time">Time</span>
            </SectionLabel>
            <p className="mb-4 font-display text-2xl font-bold uppercase leading-none tracking-wide">{longDate(date)}</p>
            <TimeGrid slots={slots} selection={effective} onPick={pickHour} />
          </section>

          <section aria-labelledby="s-details">
            <SectionLabel n={3}>
              <span id="s-details">Your details</span>
            </SectionLabel>
            <DetailsForm
              value={details}
              errors={errors}
              showErrors={showErrors}
              touched={touched}
              maxPlayers={settings.maxPlayers}
              limit={limit}
              nameRef={nameRef}
              phoneRef={phoneRef}
              onChange={patchDetails}
              onBlurField={(f) => setTouched((t) => ({ ...t, [f]: true }))}
              onSubmit={onAction}
            />
          </section>
        </div>

        {isDesktop && (
          <aside className="relative">
            <div className="sticky top-24">
              <SummaryCard {...summary} surface={surfaceRef} />
            </div>
          </aside>
        )}
      </div>
      {!isDesktop && <SummaryBar {...summary} surface={surfaceRef} />}
    </main>
  );
}
