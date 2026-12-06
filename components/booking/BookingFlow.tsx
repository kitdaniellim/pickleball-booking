"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { addDays, maxDurationFrom, priceFor, rateFor, slotsFor, todayISO, isPeak } from "@/lib/schedule";
import { useHydrated, useStore } from "@/lib/store";
import type { Booking, ISODate } from "@/lib/types";
import { DateStrip, type DayInfo } from "./DateStrip";
import { TimeGrid, type Selection } from "./TimeGrid";
import { DurationControl } from "./DurationControl";
import { DetailsForm, type Details } from "./DetailsForm";
import { SummaryBar, SummaryCard, type BreakdownLine } from "./Summary";
import { CourtSheet } from "./CourtSheet";
import { Ticket } from "./Ticket";
import { monthLong, longDate } from "./dates";
import { phoneDigits, phoneError } from "./phone";
import { useLiveNow, useMediaQuery } from "./hooks";

const CONTACT_KEY = "dink-yard-contact";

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

function SectionLabel({ n, children, aside }: { n: number; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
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
    <div className="mx-auto max-w-6xl px-4 pb-40 pt-24" aria-busy="true" aria-label="Loading schedule">
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-[98px] w-[78px] shrink-0 animate-pulse rounded-2xl bg-paper-2" />
        ))}
      </div>
      <div className="mt-10 grid grid-cols-4 gap-1.5">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-xl bg-paper-2" />
        ))}
      </div>
    </div>
  );
}

export function BookingFlow({ initialDate, initialStart }: { initialDate?: string; initialStart?: number }) {
  const hydrated = useHydrated();
  if (!hydrated) return <Skeleton />;
  return <Flow initialDate={initialDate} initialStart={initialStart} />;
}

function Flow({ initialDate, initialStart }: { initialDate?: string; initialStart?: number }) {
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
    const slots = slotsFor(settings, initialDate, bookings, blocks, now);
    return maxDurationFrom(settings, slots, initialStart) > 0 ? { start: initialStart, hours: 1 } : null;
  });

  const [details, setDetails] = useState<Details>(() => ({ ...readContact(), players: 2, notes: "" }));
  const [touched, setTouched] = useState({ name: false, phone: false });
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Booking | null>(null);
  const [courtOpen, setCourtOpen] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const detailsRef = useRef<HTMLElement>(null);

  const slots = useMemo(() => slotsFor(settings, date, bookings, blocks, now), [settings, date, bookings, blocks, now]);

  /** Selection re-validated against live data (another tab may have taken the slot). */
  const effective: Selection | null = useMemo(() => {
    if (!sel) return null;
    const avail = maxDurationFrom(settings, slots, sel.start);
    if (avail === 0) return null;
    return { start: sel.start, hours: Math.min(sel.hours, avail) };
  }, [sel, slots, settings]);

  const available = effective ? maxDurationFrom(settings, slots, effective.start) : 0;
  const hours = effective?.hours ?? 0;
  const total = effective ? priceFor(settings, date, effective.start, effective.hours) : 0;

  const lines: BreakdownLine[] = useMemo(() => {
    if (!effective) return [];
    const out: BreakdownLine[] = [];
    for (let h = effective.start; h < effective.start + effective.hours; h++) {
      const peak = isPeak(settings, date, h);
      const label = peak ? "peak" : "off-peak";
      const last = out[out.length - 1];
      if (last && last.label === label) last.hours++;
      else out.push({ label, hours: 1, rate: rateFor(settings, date, h) });
    }
    return out;
  }, [effective, settings, date]);
  const mixed = lines.length > 1;

  const errors = {
    name: details.name.trim().length < 2 ? "Enter your name." : null,
    phone: phoneError(details.phone),
  };
  const valid = !errors.name && !errors.phone;

  const clearError = () => setError(null);

  const pickDate = useCallback((iso: ISODate) => {
    setDate(iso);
    setError(null);
    if (typeof window !== "undefined") {
      const u = new URL(window.location.href);
      u.searchParams.set("date", iso);
      u.searchParams.delete("start");
      window.history.replaceState(null, "", u);
    }
  }, []);

  const pickHour = (h: number) => {
    clearError();
    const cur = effective;
    let next: Selection;
    if (!cur) next = { start: h, hours: 1 };
    else if (h === cur.start && cur.hours === 1) {
      setSel(null);
      return;
    } else if (h >= cur.start && h < cur.start + cur.hours) {
      // inside the range: trim the range to end at this slot (or restart if it is the start)
      next = h === cur.start ? { start: h, hours: 1 } : { start: cur.start, hours: h - cur.start + 1 };
    } else if (h > cur.start && maxDurationFrom(settings, slots, cur.start) >= h - cur.start + 1) {
      next = { start: cur.start, hours: h - cur.start + 1 };
    } else next = { start: h, hours: 1 };
    setSel(next);
    if (typeof window !== "undefined") {
      const u = new URL(window.location.href);
      u.searchParams.set("date", date);
      u.searchParams.set("start", String(next.start));
      window.history.replaceState(null, "", u);
    }
  };

  const setHours = (n: number) => {
    clearError();
    if (effective) setSel({ start: effective.start, hours: n });
  };

  const patchDetails = (p: Partial<Details>) => {
    clearError();
    setDetails((d) => ({ ...d, ...p }));
  };

  const submit = () => {
    if (!effective) return;
    setBusy(true);
    setError(null);
    window.setTimeout(() => {
      const res = createBooking({
        date,
        startHour: effective.start,
        hours: effective.hours,
        name: details.name.trim(),
        phone: phoneDigits(details.phone),
        players: details.players,
        notes: details.notes.trim() || undefined,
      });
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        refreshNow();
        setSel(null);
        return;
      }
      try {
        localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: details.name.trim(), phone: details.phone }));
      } catch {}
      setDone(res.booking);
      window.scrollTo({ top: 0, behavior: "auto" });
    }, 450);
  };

  const onAction = () => {
    if (!effective) return;
    if (!valid) {
      setShowErrors(true);
      detailsRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      const first = errors.name ? nameRef.current : phoneRef.current;
      window.setTimeout(() => first?.focus({ preventScroll: true }), 350);
      return;
    }
    submit();
  };

  const another = () => {
    setDone(null);
    setSel(null);
    setShowErrors(false);
    refreshNow();
  };

  if (done) {
    return (
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-20">
        <Ticket booking={done} courtName={settings.courtName} onAnother={another} />
      </main>
    );
  }

  const actionLabel = !effective ? "Choose a time" : valid ? "Confirm booking" : "Continue";
  const summary = {
    date,
    start: effective?.start ?? null,
    hours,
    total,
    lines,
    actionLabel,
    actionDisabled: !effective,
    busy,
    error,
    onAction,
  };

  return (
    <main className="mx-auto max-w-6xl px-4 pb-44 pt-24 lg:pb-16">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-12">
        <div className="space-y-9">
          <section aria-labelledby="s-date">
            <SectionLabel n={1} aside={<CourtSheet open={courtOpen} onOpen={() => setCourtOpen(true)} onClose={() => setCourtOpen(false)} />}>
              <span id="s-date">Date</span>
            </SectionLabel>
            <p className="mb-2 text-sm text-muted">{monthLong(date)}</p>
            <DateStrip days={days} today={today} tomorrow={tomorrow} value={date} onChange={pickDate} />
          </section>

          <section aria-labelledby="s-time">
            <SectionLabel n={2}>
              <span id="s-time">Time</span>
            </SectionLabel>
            <p className="mb-4 font-display text-2xl font-bold uppercase leading-none tracking-wide">{longDate(date)}</p>
            <TimeGrid slots={slots} selection={effective} onPick={pickHour} />
            <div className="mt-6">
              <DurationControl maxHours={settings.maxHours} available={available} value={hours} onChange={setHours} />
            </div>
            {effective && mixed && !isDesktop && (
              <div className="mt-1 rounded-xl bg-paper-2 px-4 py-3 text-sm">
                {lines.map((l) => (
                  <p key={l.label} className="flex justify-between">
                    <span>
                      {l.hours} h {l.label}
                    </span>
                    <span className="font-semibold">₱{(l.hours * l.rate).toLocaleString("en-PH")}</span>
                  </p>
                ))}
              </div>
            )}
          </section>

          <section ref={detailsRef} aria-labelledby="s-details" className="scroll-mt-24">
            <SectionLabel n={3}>
              <span id="s-details">Your details</span>
            </SectionLabel>
            <DetailsForm
              value={details}
              errors={errors}
              showErrors={showErrors}
              touched={touched}
              maxPlayers={settings.maxPlayers}
              nameRef={nameRef}
              phoneRef={phoneRef}
              onChange={patchDetails}
              onBlurField={(f) => setTouched((t) => ({ ...t, [f]: true }))}
            />
          </section>
        </div>

        {isDesktop && (
          <aside className="relative">
            <div className="sticky top-24">
              <SummaryCard {...summary} />
            </div>
          </aside>
        )}
      </div>
      {!isDesktop && <SummaryBar {...summary} />}
    </main>
  );
}
