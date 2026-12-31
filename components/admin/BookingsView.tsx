"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Odometer } from "@/components/ui/Odometer";
import { formatPeso, formatRange } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";
import { BookingSheet } from "./BookingSheet";
import { PayChip, StatusChip, Toolbar } from "./Chips";
import { useToast } from "./Toast";
import { bookingEnded, csvEscape, csvPhone, fmtDay, phoneMatches, useNow } from "./lib";

type When = "upcoming" | "past" | "cancelled";
type Pay = "all" | "paid" | "unpaid";

const WHEN: { v: When; label: string }[] = [
  { v: "upcoming", label: "Upcoming" },
  { v: "past", label: "Past" },
  { v: "cancelled", label: "Cancelled" },
];
const PAY: { v: Pay; label: string }[] = [
  { v: "all", label: "All" },
  { v: "paid", label: "Paid" },
  { v: "unpaid", label: "Unpaid" },
];

const sortKey = (b: Booking) => `${b.date}-${String(b.startHour).padStart(2, "0")}`;

/** Rows that survive a filter change glide from where they were to where they are now. */
function useGlide() {
  const box = useRef<HTMLDivElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, number>();
    box.current?.querySelectorAll<HTMLElement>("[data-row]").forEach((el) => {
      if (!el.offsetParent) return; // the hidden layout (cards vs table)
      const key = el.dataset.row!;
      const top = el.offsetTop;
      next.set(key, top);
      const old = tops.current.get(key);
      if (still || old === undefined || old === top) return;
      const moved = new DOMMatrix(getComputedStyle(el).transform).m42; // mid-glide offset
      el.getAnimations().forEach((a) => a.id === "glide" && a.cancel());
      el.animate([{ transform: `translateY(${old + moved - top}px)` }, { transform: "none" }], {
        id: "glide",
        duration: 240,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    });
    tops.current = next;
  });
  return box;
}

export function BookingsView() {
  const bookings = useStore((s) => s.bookings);
  const now = useNow(60_000);
  const toast = useToast();
  const [q, setQ] = useState("");
  const [when, setWhen] = useState<When>("upcoming");
  const [pay, setPay] = useState<Pay>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const glide = useGlide();

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out = bookings.filter((b) => {
      const ended = bookingEnded(b, now);
      if (when === "cancelled" ? b.status !== "cancelled" : b.status === "cancelled") return false;
      if (when === "upcoming" && (ended || b.status !== "confirmed")) return false;
      if (when === "past" && !ended && b.status === "confirmed") return false;
      if (pay !== "all" && (b.paymentStatus === "paid") !== (pay === "paid")) return false;
      if (!term) return true;
      return (
        b.name.toLowerCase().includes(term) ||
        b.ref.toLowerCase().includes(term) ||
        phoneMatches(b.phone, term)
      );
    });
    out.sort((a, b) => (when === "upcoming" ? sortKey(a).localeCompare(sortKey(b)) : sortKey(b).localeCompare(sortKey(a))));
    return out;
  }, [bookings, now, q, when, pay]);

  function exportCsv() {
    const head = ["Ref", "Date", "Start", "End", "Hours", "Name", "Phone", "Email", "Players", "Total", "Payment", "Status", "Notes"];
    const rows = list.map((b) => [
      b.ref, b.date, `${b.startHour}:00`, `${b.startHour + b.hours}:00`, b.hours, b.name, csvPhone(b.phone), b.email,
      b.players, b.total, b.paymentStatus, b.status, b.notes,
    ]);
    const csv = [head, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `bookings-${when}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${list.length} ${list.length === 1 ? "booking" : "bookings"}`);
  }

  const filtered = q !== "" || pay !== "all" || when !== "upcoming";
  function clearFilters() {
    setQ("");
    setPay("all");
    setWhen("upcoming");
    search.current?.focus();
  }
  const emptyText = q.trim()
    ? `Nothing matches “${q.trim()}”`
    : `No ${pay === "all" ? "" : `${pay} `}${when} bookings`;

  function open(el: HTMLElement | null | undefined, id: string) {
    el?.focus({ preventScroll: true }); // the sheet rings and returns to this
    setOpenId(id);
  }

  const chip = (on: boolean) =>
    `min-h-11 cursor-pointer rounded-full px-[min(1rem,3.5vw)] text-[15px] font-semibold transition-[background-color,color,transform] duration-150 active:scale-95 ${
      on ? "bg-ink text-paper" : "text-ink hover:bg-line"
    }`;
  const th = "px-3 py-3 font-semibold";
  const td = "px-3 py-3 align-middle";

  return (
    <div>
      <h1 className="sr-only">Bookings</h1>
      <Toolbar
        meta={
          <>
            <Odometer value={String(list.length)} className="align-bottom" /> {list.length === 1 ? "booking" : "bookings"}
          </>
        }
      >
        <button
          type="button"
          onClick={exportCsv}
          disabled={!list.length}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-ink px-4 text-[15px] font-semibold text-paper transition-transform active:scale-95 disabled:cursor-default disabled:opacity-40"
        >
          <Download size={17} aria-hidden />
          Export CSV
        </button>
      </Toolbar>

      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input
          ref={search}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, phone or ref"
          aria-label="Search bookings"
          className="min-h-12 w-full rounded-full bg-white pl-11 pr-4 text-base ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-court"
        />
      </div>

      {/* two groups: side by side when there is room, stacked on phones, nothing off screen */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="When" className="flex rounded-full bg-paper-2 p-1 ring-1 ring-inset ring-line">
          {WHEN.map((o) => (
            <button type="button" key={o.v} className={chip(when === o.v)} onClick={() => setWhen(o.v)} aria-pressed={when === o.v}>
              {o.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Payment" className="flex rounded-full bg-paper-2 p-1 ring-1 ring-inset ring-line">
          {PAY.map((o) => (
            <button type="button" key={o.v} className={chip(pay === o.v)} onClick={() => setPay(o.v)} aria-pressed={pay === o.v}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <div ref={glide} className="relative">
        {list.length === 0 ? (
          <div className="adm-rise mt-10 flex flex-col items-center gap-3 text-center">
            <p className="max-w-full break-words text-muted">{emptyText}</p>
            {filtered && (
              <Button variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <>
            <ul className="mt-4 grid grid-cols-1 gap-3 md:hidden">
              {list.map((b, i) => (
                <li key={b.id} data-row={`card-${b.id}`} className="adm-rise" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                  <button
                    type="button"
                    data-key={`card-${b.id}`}
                    onClick={(e) => open(e.currentTarget, b.id)}
                    className="flex w-full cursor-pointer flex-col gap-2 rounded-[var(--radius-card)] bg-white p-4 text-left ring-1 ring-line transition-transform duration-150 active:scale-[0.99]"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate font-display text-2xl font-semibold uppercase leading-tight tracking-wide">{b.name}</span>
                        <span className="block text-sm text-muted">{b.ref}</span>
                      </span>
                      <span className="font-display text-2xl font-semibold tabular-nums">{formatPeso(b.total)}</span>
                    </span>
                    <span className="text-[15px] tabular-nums">
                      {fmtDay(b.date)} · {formatRange(b.startHour, b.hours)}
                    </span>
                    <span className="flex flex-wrap gap-2">
                      <StatusChip status={b.status} />
                      {b.status !== "cancelled" && <PayChip status={b.paymentStatus} />}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-4 hidden overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-line md:block">
              <table className="w-full table-fixed text-left text-[15px] tabular-nums">
                <colgroup>
                  <col />
                  <col className="w-[172px]" />
                  <col className="hidden w-[84px] lg:table-column" />
                  <col className="w-[92px]" />
                  <col className="w-[96px]" />
                  <col className="w-[116px]" />
                </colgroup>
                <thead className="bg-paper-2/70 text-[13px] text-muted">
                  <tr>
                    <th scope="col" className={`${th} pl-4`}>Guest</th>
                    <th scope="col" className={th}>When</th>
                    <th scope="col" className={`${th} hidden text-right lg:table-cell`}>Players</th>
                    <th scope="col" className={`${th} text-right`}>Total</th>
                    <th scope="col" className={`${th} pl-5`}>Payment</th>
                    <th scope="col" className={th}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {list.map((b) => (
                    <tr
                      key={b.id}
                      data-row={`row-${b.id}`}
                      onClick={(e) => open(e.currentTarget.querySelector("button"), b.id)}
                      className="adm-rise cursor-pointer transition-colors hover:bg-paper focus-within:bg-paper"
                    >
                      <td className={`${td} pl-4`}>
                        <button type="button" data-key={`row-${b.id}`} className="max-w-full cursor-pointer truncate rounded text-left font-semibold">
                          {b.name}
                        </button>
                        <span className="block truncate text-sm text-muted">
                          {b.ref}
                          <span className="hidden lg:inline"> · {b.phone}</span>
                        </span>
                      </td>
                      <td className={td}>
                        {fmtDay(b.date)}
                        <span className="block whitespace-nowrap text-sm text-muted">{formatRange(b.startHour, b.hours)}</span>
                      </td>
                      <td className={`${td} hidden text-right lg:table-cell`}>{b.players}</td>
                      <td className={`${td} text-right font-medium`}>{formatPeso(b.total)}</td>
                      <td className={`${td} pl-5`}>{b.status !== "cancelled" && <PayChip status={b.paymentStatus} />}</td>
                      <td className={td}><StatusChip status={b.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <BookingSheet id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
