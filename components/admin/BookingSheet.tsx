"use client";

import { useRef, useState } from "react";
import { Ban, Check, CircleDollarSign, Phone, RotateCcw, UserX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatPeso, formatRange, fromISODate } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { BookingStatus } from "@/lib/types";
import { PayChip } from "./Chips";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { conflictsFor, fmtDay, reasonLabel, useNow } from "./lib";

export function BookingSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  // Keep the last booking mounted while the sheet slides out.
  const [shownId, setShownId] = useState(id);
  if (id && id !== shownId) setShownId(id);
  const ref = useStore((s) => s.bookings.find((b) => b.id === shownId)?.ref);

  return (
    <Sheet open={!!id} onClose={onClose} label="Booking details" title={ref}>
      {shownId && <Body key={shownId} id={shownId} />}
    </Sheet>
  );
}

/** The header wears the same colour as the block it was opened from. */
const HEAD: Record<BookingStatus, { label: string; cls: string }> = {
  confirmed: { label: "Confirmed", cls: "bg-court text-paper" },
  completed: { label: "Completed", cls: "bg-turf-deep text-paper" },
  no_show: { label: "No-show", cls: "bg-danger text-paper" },
  cancelled: { label: "Cancelled", cls: "bg-paper-2 text-ink ring-1 ring-inset ring-line" },
};

const find = (id: string) => useStore.getState().bookings.find((b) => b.id === id);
const focusSheet = () => document.querySelector<HTMLElement>('[data-admin-sheet] [role="dialog"]')?.focus();

function Body({ id }: { id: string }) {
  const booking = useStore((s) => s.bookings.find((b) => b.id === id));
  const setPaymentStatus = useStore((s) => s.setPaymentStatus);
  const setBookingStatus = useStore((s) => s.setBookingStatus);
  const cancelBooking = useStore((s) => s.cancelBooking);
  const restoreBooking = useStore((s) => s.restoreBooking);
  const toast = useToast();
  const statusRow = useRef<HTMLDivElement>(null);
  const bookings = useStore((s) => s.bookings);
  const blocks = useStore((s) => s.blocks);
  const now = useNow();
  // A double tap must not undo itself: after a change, presses are ignored for a moment.
  const quietUntil = useRef(0);
  function once(act: () => void) {
    if (performance.now() < quietUntil.current) return;
    quietUntil.current = performance.now() + 750;
    act();
  }

  if (!booking) return <p className="py-8 text-muted">This booking is gone.</p>;
  const b = booking;
  const live = b.status !== "cancelled";
  const paid = b.paymentStatus === "paid";
  const head = HEAD[b.status];
  const startsAt = fromISODate(b.date);
  startsAt.setHours(b.startHour);
  const started = startsAt <= now;
  // who holds this time now, if the booking was cancelled
  const taken = live
    ? []
    : [
        ...conflictsFor(bookings, b.date, b.startHour, b.hours).map((o) => ({ id: o.id, who: o.name, when: formatRange(o.startHour, o.hours) })),
        ...blocks
          .filter((o) => o.date === b.date && o.startHour < b.startHour + b.hours && b.startHour < o.startHour + o.hours)
          .map((o) => ({ id: o.id, who: `Blocked: ${reasonLabel(o.reason)}`, when: formatRange(o.startHour, o.hours) })),
      ];

  function restore() {
    if (!restoreBooking(b.id)) return;
    focusSheet();
    toast("Booking restored", {
      action: {
        label: "Undo",
        onClick: () => {
          if (find(b.id)?.status === "confirmed") cancelBooking(b.id);
          focusSheet();
        },
      },
    });
  }

  function togglePaid() {
    const was = b.paymentStatus;
    setPaymentStatus(b.id, paid ? "unpaid" : "paid");
    toast(paid ? "Marked unpaid" : "Marked paid", {
      action: {
        label: "Undo",
        onClick: () => {
          setPaymentStatus(b.id, was);
          focusSheet();
        },
      },
    });
  }

  function setStatus(next: BookingStatus, msg: string) {
    const was = b.status;
    setBookingStatus(b.id, next);
    // the buttons that were pressed are replaced: move focus to what took their place
    requestAnimationFrame(() => statusRow.current?.querySelector("button")?.focus());
    toast(msg, {
      action: {
        label: "Undo",
        onClick: () => {
          // changed again since? then leave it
          if (find(b.id)?.status === next) setBookingStatus(b.id, was);
          focusSheet();
        },
      },
    });
  }

  function cancel() {
    const was = b.status;
    cancelBooking(b.id);
    focusSheet();
    toast("Booking cancelled", {
      action: {
        label: "Undo",
        onClick: () => {
          if (restoreBooking(b.id)) setBookingStatus(b.id, was);
          else toast("Time taken since. Still cancelled.", "error");
          focusSheet();
        },
      },
    });
  }

  const rows: [string, string][] = [
    ["Players", String(b.players)],
    ["Total", formatPeso(b.total)],
    ["Payment", "On site"],
    ...(b.email ? ([["Email", b.email]] as [string, string][]) : []),
    ...(b.notes ? ([["Notes", b.notes]] as [string, string][]) : []),
  ];

  return (
    <div>
      <div className={`rounded-xl px-4 py-3 transition-colors duration-200 ${head.cls}`}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-3xl font-semibold uppercase leading-none tracking-wide">{b.name}</h2>
          {live && <PayChip status={b.paymentStatus} onDark />}
        </div>
        <p className="mt-2 text-[15px] tabular-nums">
          {fmtDay(b.date)} · {formatRange(b.startHour, b.hours)}
        </p>
        <p className="text-[13px] font-semibold">{head.label}</p>
      </div>

      <dl className="mt-3 divide-y divide-line rounded-2xl bg-paper-2/70 px-4">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5 text-[15px]">
            <dt className="text-muted">{k}</dt>
            <dd className="min-w-0 break-words text-right font-medium tabular-nums">{v}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 py-1 text-[15px]">
          <dt className="text-muted">Phone</dt>
          <dd>
            <a href={`tel:${b.phone}`} className="inline-flex min-h-11 items-center gap-2 font-medium tabular-nums underline-offset-2 hover:underline">
              <Phone size={16} aria-hidden />
              {b.phone}
            </a>
          </dd>
        </div>
      </dl>

      {live && (
        <div className="mt-4 grid gap-2.5">
          <Button variant={paid ? "ghost" : "primary"} size="lg" onClick={() => once(togglePaid)}>
            <CircleDollarSign size={20} aria-hidden />
            {paid ? "Mark unpaid" : "Mark paid"}
          </Button>

          {/* nobody has completed or missed a game that has not started */}
          {(b.status !== "confirmed" || started) && (
            <div ref={statusRow} className="grid grid-flow-col auto-cols-fr gap-2.5">
              {b.status === "confirmed" ? (
                <>
                  <Button variant="ghost" onClick={() => once(() => setStatus("completed", "Marked completed"))}>
                    <Check size={18} aria-hidden />
                    Completed
                  </Button>
                  <Button variant="ghost" onClick={() => once(() => setStatus("no_show", "Marked no-show"))}>
                    <UserX size={18} aria-hidden />
                    No-show
                  </Button>
                </>
              ) : (
                <Button variant="ghost" onClick={() => once(() => setStatus("confirmed", "Back to confirmed"))}>
                  <RotateCcw size={18} aria-hidden />
                  Back to confirmed
                </Button>
              )}
            </div>
          )}

          <Button variant="danger" className="mt-2" onClick={() => once(cancel)}>
            <Ban size={18} aria-hidden />
            Cancel booking
          </Button>
        </div>
      )}

      {!live && (
        <div className="mt-4 grid gap-2.5">
          {taken.length > 0 && (
            <ul data-taken className="divide-y divide-line rounded-2xl px-4 ring-1 ring-line">
              {taken.map((t) => (
                <li key={t.id} className="flex justify-between gap-4 py-2.5 text-[15px]">
                  <span className="min-w-0 break-words font-semibold">{t.who}</span>
                  <span className="shrink-0 tabular-nums text-muted">{t.when}</span>
                </li>
              ))}
            </ul>
          )}
          <Button variant="dark" size="lg" disabled={taken.length > 0} onClick={() => once(restore)}>
            <RotateCcw size={18} aria-hidden />
            Restore booking
          </Button>
        </div>
      )}
    </div>
  );
}
