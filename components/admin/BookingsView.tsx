"use client";

import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { formatPeso, formatRange } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";
import { BookingSheet } from "./BookingSheet";
import { PayChip, StatusChip, Toolbar } from "./Chips";
import { useToast } from "./Toast";
import { bookingEnded, csvEscape, fmtDay, useNow } from "./lib";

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

export function BookingsView() {
  const bookings = useStore((s) => s.bookings);
  const now = useNow(60_000);
  const toast = useToast();
  const [q, setQ] = useState("");
  const [when, setWhen] = useState<When>("upcoming");
  const [pay, setPay] = useState<Pay>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const digits = term.replace(/\D/g, "");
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
        (digits.length > 1 && b.phone.replace(/\D/g, "").includes(digits))
      );
    });
    out.sort((a, b) => (when === "upcoming" ? sortKey(a).localeCompare(sortKey(b)) : sortKey(b).localeCompare(sortKey(a))));
    return out;
  }, [bookings, now, q, when, pay]);

  function exportCsv() {
    const head = ["Ref", "Date", "Start", "End", "Hours", "Name", "Phone", "Email", "Players", "Total", "Payment", "Status", "Notes"];
    const rows = list.map((b) => [
      b.ref, b.date, `${b.startHour}:00`, `${b.startHour + b.hours}:00`, b.hours, b.name, b.phone, b.email,
      b.players, b.total, b.paymentStatus, b.status, b.notes,
    ]);
    const csv = [head, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `bookings-${when}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${list.length} ${list.length === 1 ? "booking" : "bookings"}`);
  }

  const chip = (on: boolean) =>
    `min-h-11 cursor-pointer rounded-full px-4 text-[15px] font-semibold transition-[background-color,color,transform] duration-150 active:scale-95 ${
      on ? "bg-ink text-paper" : "bg-paper-2 text-ink hover:bg-line"
    }`;

  return (
    <div>
      <Toolbar meta={`${list.length} ${list.length === 1 ? "booking" : "bookings"}`}>
        <button
          onClick={exportCsv}
          disabled={!list.length}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-ink px-4 text-[15px] font-semibold text-paper transition-transform active:scale-95 disabled:opacity-40"
        >
          <Download size={17} aria-hidden />
          Export CSV
        </button>
      </Toolbar>

      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, phone or ref"
          aria-label="Search bookings"
          className="min-h-12 w-full rounded-full bg-white pl-11 pr-4 text-base ring-1 ring-line outline-none placeholder:text-muted/70 focus:ring-2 focus:ring-optic-deep"
        />
      </div>

      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {WHEN.map((o) => (
          <button key={o.v} className={chip(when === o.v)} onClick={() => setWhen(o.v)} aria-pressed={when === o.v}>
            {o.label}
          </button>
        ))}
        <span className="mx-1 w-px shrink-0 self-stretch bg-line" aria-hidden />
        {PAY.map((o) => (
          <button key={o.v} className={chip(pay === o.v)} onClick={() => setPay(o.v)} aria-pressed={pay === o.v}>
            {o.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="mt-10 text-center text-muted">No bookings match.</p>
      ) : (
        <>
          <ul className="mt-4 grid gap-3 md:hidden">
            {list.map((b, i) => (
              <li key={b.id} className="adm-rise" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                <button
                  onClick={() => setOpenId(b.id)}
                  className="flex w-full cursor-pointer flex-col gap-2 rounded-[var(--radius-card)] bg-white p-4 text-left ring-1 ring-line transition-transform duration-150 active:scale-[0.99]"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-display text-2xl font-semibold uppercase leading-tight tracking-wide">{b.name}</span>
                      <span className="block text-sm text-muted">{b.ref}</span>
                    </span>
                    <span className="font-display text-2xl font-semibold">{formatPeso(b.total)}</span>
                  </span>
                  <span className="text-[15px]">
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
            <table className="w-full text-left text-[15px]">
              <thead className="bg-paper-2/70 text-[13px] text-muted">
                <tr>
                  {["Guest", "When", "Players", "Total", "Payment", "Status"].map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => setOpenId(b.id)}
                    className="adm-rise cursor-pointer transition-colors hover:bg-paper/70"
                  >
                    <td className="px-4 py-3">
                      <button className="text-left font-semibold" onClick={() => setOpenId(b.id)}>
                        {b.name}
                      </button>
                      <span className="block text-sm text-muted">{b.ref} · {b.phone}</span>
                    </td>
                    <td className="px-4 py-3">
                      {fmtDay(b.date)}
                      <span className="block text-sm text-muted">{formatRange(b.startHour, b.hours)}</span>
                    </td>
                    <td className="px-4 py-3">{b.players}</td>
                    <td className="px-4 py-3 font-medium">{formatPeso(b.total)}</td>
                    <td className="px-4 py-3">{b.status !== "cancelled" && <PayChip status={b.paymentStatus} />}</td>
                    <td className="px-4 py-3"><StatusChip status={b.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <BookingSheet id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
