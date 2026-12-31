"use client";

import { CalendarDays, Clock3, Lock, Users } from "lucide-react";
import { formatPeso, formatRange } from "@/lib/schedule";
import type { Booking, BookingStatus, PaymentStatus } from "@/lib/types";
import { shortDate, startDateOf } from "./dates";

export const CANCEL_WINDOW_HOURS = 2;

const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  confirmed: { label: "Confirmed", cls: "bg-ok/15 text-turf-deep" },
  cancelled: { label: "Cancelled", cls: "bg-danger/12 text-[#9c2f1f]" },
  completed: { label: "Completed", cls: "bg-ink/8 text-ink-2" },
  no_show: { label: "No show", cls: "bg-danger/12 text-[#9c2f1f]" },
};

const PAY: Record<PaymentStatus, string> = { unpaid: "Pay at the court", paid: "Paid", refunded: "Refunded" };

/** `closed`: still ahead of you, but too near the start to cancel online. */
export function cancelState(b: Booking, now: Date): { can: boolean; closed: boolean } {
  const left = startDateOf(b.date, b.startHour).getTime() - now.getTime();
  if (b.status !== "confirmed" || left <= 0) return { can: false, closed: false };
  const closed = left <= CANCEL_WINDOW_HOURS * 3600_000;
  return { can: !closed, closed };
}

interface Props {
  booking: Booking;
  now: Date;
  onCancel: (id: string, byKeyboard: boolean) => void;
  /** just cancelled and about to fold: keeps its height so nothing moves under the finger */
  leaving?: boolean;
}

export function BookingCard({ booking: b, now, onCancel, leaving }: Props) {
  const { can, closed } = cancelState(b, now);
  const st = STATUS[b.status];
  const off = b.status === "cancelled" || b.status === "no_show";

  return (
    <article tabIndex={-1} data-booking={b.id} className={`rounded-[1.25rem] p-4 tabular-nums ring-1 ring-inset ring-line ${off ? "bg-paper-2/60" : "bg-white"}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h3 className="whitespace-nowrap font-display text-3xl font-bold uppercase leading-none tracking-wide">{b.ref}</h3>
        <div className="flex min-h-6 flex-wrap justify-end gap-1.5">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${st.cls}`}>{st.label}</span>
          {!(off && b.paymentStatus === "unpaid") && (
            <span className="rounded-full bg-paper-2 px-2.5 py-1 text-xs font-semibold text-ink-2">{PAY[b.paymentStatus]}</span>
          )}
        </div>
      </div>
      <dl className={`mt-3 grid gap-1.5 text-[15px] ${off ? "text-muted" : ""}`}>
        <div className="flex items-center gap-2.5">
          <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
          <dt className="sr-only">Date</dt>
          <dd className="font-semibold">{shortDate(b.date)}</dd>
        </div>
        <div className="flex items-center gap-2.5">
          <Clock3 className="size-4 shrink-0 text-muted" aria-hidden />
          <dt className="sr-only">Time</dt>
          <dd>
            {formatRange(b.startHour, b.hours)} <span className="text-muted">· {b.hours} h</span>
          </dd>
        </div>
        <div className="flex items-center gap-2.5">
          <Users className="size-4 shrink-0 text-muted" aria-hidden />
          <dt className="sr-only">Players</dt>
          <dd>
            {b.players} {b.players === 1 ? "player" : "players"} <span className="text-muted">· {formatPeso(b.total)}</span>
          </dd>
        </div>
      </dl>
      {(can || closed || leaving) && (
        <div className={`mt-4 border-t border-line pt-3 ${leaving ? "invisible" : ""}`}>
          {can || leaving ? (
            <button
              type="button"
              onClick={(e) => onCancel(b.id, e.detail === 0)}
              className="min-h-11 cursor-pointer rounded-full px-5 text-[15px] font-semibold text-danger ring-1 ring-inset ring-danger/40 transition-[background-color,scale] hover:bg-danger/10 active:scale-[0.96]"
            >
              Cancel booking
            </button>
          ) : (
            <p className="flex min-h-11 items-center gap-2 text-[15px] font-semibold text-muted">
              <Lock className="size-4" aria-hidden />
              Cancelling closed
            </p>
          )}
        </div>
      )}
    </article>
  );
}
