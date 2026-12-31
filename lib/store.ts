"use client";

import { useEffect, useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { brand } from "./brand";
import { addDays, clubNow, fromISODate, isRangeOpen, makeRef, priceFor, todayISO, uid } from "./schedule";
import type { Block, Booking, PaymentStatus, Settings, BookingStatus } from "./types";

/**
 * MVP data layer: one zustand store persisted to localStorage. Every action here maps to one
 * future Supabase call (insert/update on `bookings`, `blocks`, `settings`), so swapping the
 * backend means replacing these bodies, not the components.
 *
 * Note: localStorage is per device. Admin and client only "share" data when opened in the
 * same browser. That is expected for the POC.
 */

export const DEFAULT_SETTINGS: Settings = {
  courtName: "Court 1",
  openHour: 6,
  closeHour: 22,
  offPeakRate: 400,
  peakRate: 600,
  peakStart: 17,
  peakEnd: 22,
  maxHours: 3,
  bookingWindowDays: 14,
  maxPlayers: 4,
  maxActivePerPhone: 2,
};

export interface NewBooking {
  date: string;
  startHour: number;
  hours: number;
  name: string;
  phone: string;
  email?: string;
  players: number;
  notes?: string;
}

export type CreateResult = { ok: true; booking: Booking } | { ok: false; error: string };

interface State {
  settings: Settings;
  bookings: Booking[];
  blocks: Block[];
  seeded: boolean;
  createBooking: (b: NewBooking) => CreateResult;
  cancelBooking: (id: string) => void;
  /** Undo a cancellation. False when someone else has taken the time since. */
  restoreBooking: (id: string) => boolean;
  setBookingStatus: (id: string, status: BookingStatus) => void;
  setPaymentStatus: (id: string, status: PaymentStatus) => void;
  addBlock: (b: Omit<Block, "id">) => void;
  removeBlock: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  resetDemoData: () => void;
}

function seed(settings: Settings): Booking[] {
  const t = todayISO();
  const mk = (dayOffset: number, startHour: number, hours: number, name: string, paid: boolean): Booking => {
    const date = addDays(t, dayOffset);
    return {
      id: uid(),
      ref: makeRef(brand.refPrefix),
      date,
      startHour,
      hours,
      name,
      phone: "09" + String(170000000 + Math.floor(Math.random() * 9999999)),
      players: 4,
      total: priceFor(settings, date, startHour, hours),
      paymentMethod: "onsite",
      paymentStatus: paid ? "paid" : "unpaid",
      status: "confirmed",
      createdAt: new Date().toISOString(),
    };
  };
  return [
    mk(0, 18, 2, "Marco Reyes", true),
    mk(0, 20, 1, "Ana Villanueva", false),
    mk(1, 7, 1, "Jun Santos", false),
    mk(1, 17, 2, "Bea Lim", false),
    mk(2, 19, 2, "Carlo Tan", true),
    mk(3, 6, 2, "Morning Dinkers", false),
    mk(5, 18, 3, "Rica Gomez", false),
  ];
}

/** Last 10 digits, so "0917 123 4567", "+63 917 123 4567" and "09171234567" all match. */
export const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-10);

/** Start of a booking on the club's wall clock (comparable with clubNow()). */
const startOf = (b: Pick<Booking, "date" | "startHour">) => {
  const d = fromISODate(b.date);
  d.setHours(b.startHour);
  return d.getTime();
};

const isUpcoming = (b: Booking, now = clubNow().getTime()) => b.status === "confirmed" && startOf(b) > now;

/**
 * Demo data goes stale: it is seeded once and persisted, so after a few days every sample booking is in
 * the past and the admin looks empty. If no sample booking is upcoming, re-seed the samples relative to
 * today. The client's own bookings (`mine`) are always kept.
 */
function refreshDemo(bookings: Booking[], settings: Settings): Booking[] | null {
  const samples = bookings.filter((b) => !b.mine);
  if (samples.some((b) => isUpcoming(b))) return null;
  return [...bookings.filter((b) => b.mine), ...seed(settings)];
}

const initial = () => ({
  settings: DEFAULT_SETTINGS,
  bookings: seed(DEFAULT_SETTINGS),
  blocks: [{ id: uid(), date: addDays(todayISO(), 4), startHour: 6, hours: 3, reason: "maintenance" as const, note: "Line repaint" }],
  seeded: true,
});

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),

      createBooking: (nb) => {
        const { settings, bookings, blocks } = get();
        if (nb.hours < 1 || nb.hours > settings.maxHours) return { ok: false, error: `Bookings are 1 to ${settings.maxHours} hours.` };
        if (!isRangeOpen(settings, nb.date, nb.startHour, nb.hours, bookings, blocks))
          return { ok: false, error: "Someone just took that time. Pick another slot." };
        const key = phoneKey(nb.phone);
        const held = bookings.filter((b) => phoneKey(b.phone) === key && isUpcoming(b)).length;
        if (held >= settings.maxActivePerPhone)
          return {
            ok: false,
            error: `This number already has ${held} upcoming booking${held === 1 ? "" : "s"}.`,
          };
        const booking: Booking = {
          ...nb,
          id: uid(),
          ref: makeRef(brand.refPrefix),
          total: priceFor(settings, nb.date, nb.startHour, nb.hours),
          paymentMethod: "onsite",
          paymentStatus: "unpaid",
          status: "confirmed",
          mine: true,
          createdAt: new Date().toISOString(),
        };
        set({ bookings: [...bookings, booking] });
        return { ok: true, booking };
      },

      cancelBooking: (id) =>
        set((s) => ({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, status: "cancelled" } : b)) })),

      restoreBooking: (id) => {
        const { bookings, blocks } = get();
        const b = bookings.find((x) => x.id === id);
        if (!b || b.status !== "cancelled") return false;
        const clash = (o: { date: string; startHour: number; hours: number }) =>
          o.date === b.date && o.startHour < b.startHour + b.hours && b.startHour < o.startHour + o.hours;
        if (bookings.some((o) => o.id !== id && o.status !== "cancelled" && clash(o)) || blocks.some(clash)) return false;
        set({ bookings: bookings.map((x) => (x.id === id ? { ...x, status: "confirmed" } : x)) });
        return true;
      },

      setBookingStatus: (id, status) =>
        set((s) => ({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, status } : b)) })),

      setPaymentStatus: (id, paymentStatus) =>
        set((s) => ({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, paymentStatus } : b)) })),

      addBlock: (b) => set((s) => ({ blocks: [...s.blocks, { ...b, id: uid() }] })),

      removeBlock: (id) => set((s) => ({ blocks: s.blocks.filter((b) => b.id !== id) })),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      resetDemoData: () => set(initial()),
    }),
    {
      name: "dink-yard-v1",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      // Older saves lack newer settings fields: fill them from the defaults.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>;
        return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...p.settings } };
      },
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const fresh = refreshDemo(state.bookings, state.settings);
        if (fresh) useStore.setState({ bookings: fresh });
      },
    },
  ),
);

/**
 * Rehydrates the persisted store once on the client and reports when it is ready.
 * Render skeletons until this returns true to avoid SSR/localStorage mismatches.
 */
export function useHydrated() {
  const done = useSyncExternalStore(subscribeHydration, getHydrated, getServerHydrated);
  useEffect(() => {
    if (!useStore.persist.hasHydrated()) void useStore.persist.rehydrate();
  }, []);
  return done;
}

// persist API is undefined during SSR (no localStorage), so the server snapshot is always false.
const subscribeHydration = (cb: () => void) => useStore.persist.onFinishHydration(cb);
const getHydrated = () => useStore.persist.hasHydrated();
const getServerHydrated = () => false;
