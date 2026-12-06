"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock3, Users } from "lucide-react";
import { formatPeso, formatRange } from "@/lib/schedule";
import type { Booking, BookingStatus, PaymentStatus } from "@/lib/types";
import { shortDate, startDateOf } from "./dates";

export const CANCEL_WINDOW_HOURS = 2;

const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  confirmed: { label: "Confirmed", cls: "bg-ok/15 text-turf-deep" },
  cancelled: { label: "Cancelled", cls: "bg-danger/12 text-danger" },
  completed: { label: "Completed", cls: "bg-ink/8 text-ink-2" },
  no_show: { label: "No show", cls: "bg-danger/12 text-danger" },
};

const PAY: Record<PaymentStatus, string> = { unpaid: "Pay at the court", paid: "Paid", refunded: "Refunded" };

export function cancelState(b: Booking, now: Date): { can: boolean; reason: string | null } {
  if (b.status !== "confirmed") return { can: false, reason: null };
  const start = startDateOf(b.date, b.startHour).getTime();
  if (start <= now.getTime()) return { can: false, reason: null };
  if (start - now.getTime() <= CANCEL_WINDOW_HOURS * 3600_000)
    return { can: false, reason: `Too close to start to cancel online. Cancellation closes ${CANCEL_WINDOW_HOURS} hours before.` };
  return { can: true, reason: null };
}

export function BookingCard({ booking: b, now, onCancel }: { booking: Booking; now: Date; onCancel: (id: string) => void }) {
  const [confirming, setConfirming] = useState(false);
  const { can, reason } = cancelState(b, now);
  const st = STATUS[b.status];
  const dim = b.status === "cancelled" || b.status === "no_show";

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 5000);
    return () => clearTimeout(t);
  }, [confirming]);

  return (
    <li className={`rounded-[1.25rem] bg-white p-4 ring-1 ring-line transition-opacity ${dim ? "opacity-70" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-display text-3xl font-bold uppercase leading-none tracking-wide">{b.ref}</p>
        <div className="flex flex-wrap justify-end gap-1.5">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${st.cls}`}>{st.label}</span>
          <span className="rounded-full bg-paper-2 px-2.5 py-1 text-xs font-semibold text-ink-2">{PAY[b.paymentStatus]}</span>
        </div>
      </div>
      <dl className="mt-3 grid gap-1.5 text-[15px]">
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
      {(can || reason) && (
        <div className="mt-4 border-t border-line pt-3">
          {can ? (
            confirming ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onCancel(b.id)}
                  className="min-h-11 flex-1 rounded-full bg-danger px-4 text-[15px] font-semibold text-white transition-transform active:scale-[0.97]"
                >
                  Yes, cancel this booking
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-full px-4 text-[15px] font-semibold ring-1 ring-inset ring-ink/20">
                  Keep it
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="min-h-11 rounded-full px-5 text-[15px] font-semibold text-danger ring-1 ring-inset ring-danger/40 transition-colors hover:bg-danger/10 active:scale-[0.97]"
              >
                Cancel booking
              </button>
            )
          ) : (
            <p className="text-sm text-muted">{reason}</p>
          )}
        </div>
      )}
    </li>
  );
}
