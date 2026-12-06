"use client";

import { useState } from "react";
import { Ban, Check, CircleDollarSign, Phone, RotateCcw, UserX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatPeso, formatRange } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import { PayChip, StatusChip } from "./Chips";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { fmtDay } from "./lib";

export function BookingSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  // Keep the last booking mounted while the sheet slides out.
  const [shownId, setShownId] = useState(id);
  if (id && id !== shownId) setShownId(id);

  return (
    <Sheet open={!!id} onClose={onClose} label="Booking details">
      {shownId && <Body key={shownId} id={shownId} />}
    </Sheet>
  );
}

function Body({ id }: { id: string }) {
  const booking = useStore((s) => s.bookings.find((b) => b.id === id));
  const setPaymentStatus = useStore((s) => s.setPaymentStatus);
  const setBookingStatus = useStore((s) => s.setBookingStatus);
  const cancelBooking = useStore((s) => s.cancelBooking);
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);

  if (!booking) return <p className="py-8 text-muted">This booking is gone.</p>;
  const b = booking;
  const live = b.status !== "cancelled";
  const paid = b.paymentStatus === "paid";

  const rows: [string, string][] = [
    ["When", `${fmtDay(b.date)} · ${formatRange(b.startHour, b.hours)}`],
    ["Players", String(b.players)],
    ["Total", formatPeso(b.total)],
    ["Payment", "On site"],
    ...(b.email ? ([["Email", b.email]] as [string, string][]) : []),
    ...(b.notes ? ([["Notes", b.notes]] as [string, string][]) : []),
  ];

  return (
    <div>
      <div className="pr-12">
        <p className="font-display text-3xl font-semibold uppercase leading-none tracking-wide">{b.name}</p>
        <p className="mt-1 text-sm text-muted">{b.ref}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <StatusChip status={b.status} />
          {live && <PayChip status={b.paymentStatus} />}
        </div>
      </div>

      <dl className="mt-5 divide-y divide-line rounded-2xl bg-paper-2/70 px-4">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-3 text-[15px]">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 py-3 text-[15px]">
          <dt className="text-muted">Phone</dt>
          <dd>
            <a href={`tel:${b.phone}`} className="inline-flex min-h-11 items-center gap-2 font-medium underline-offset-2 hover:underline">
              <Phone size={16} aria-hidden />
              {b.phone}
            </a>
          </dd>
        </div>
      </dl>

      {live ? (
        <div className="mt-5 grid gap-2.5">
          {(
            <Button
              variant={paid ? "ghost" : "primary"}
              size="lg"
              onClick={() => {
                setPaymentStatus(b.id, paid ? "unpaid" : "paid");
                toast(paid ? "Marked unpaid" : "Marked paid");
              }}
            >
              <CircleDollarSign size={20} aria-hidden />
              {paid ? "Mark unpaid" : "Mark paid"}
            </Button>
          )}

          {b.status === "confirmed" ? (
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="dark"
                onClick={() => {
                  setBookingStatus(b.id, "completed");
                  toast("Marked completed");
                }}
              >
                <Check size={18} aria-hidden />
                Completed
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setBookingStatus(b.id, "no_show");
                  toast("Marked no-show");
                }}
              >
                <UserX size={18} aria-hidden />
                No-show
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              onClick={() => {
                setBookingStatus(b.id, "confirmed");
                toast("Back to confirmed");
              }}
            >
              <RotateCcw size={18} aria-hidden />
              Back to confirmed
            </Button>
          )}

          {confirming ? (
            <div className="adm-rise rounded-2xl bg-danger/8 p-3 ring-1 ring-danger/25">
              <p className="px-1 pb-3 text-[15px] font-medium">Cancel this booking? The slot opens up again.</p>
              <div className="grid grid-cols-2 gap-2.5">
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  Keep it
                </Button>
                <Button
                  variant="dark"
                  className="!bg-danger"
                  onClick={() => {
                    cancelBooking(b.id);
                    setConfirming(false);
                    toast("Booking cancelled");
                  }}
                >
                  Yes, cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" onClick={() => setConfirming(true)}>
              <Ban size={18} aria-hidden />
              Cancel booking
            </Button>
          )}
        </div>
      ) : (
        <p className="mt-5 text-sm text-muted">Cancelled bookings are read only.</p>
      )}
    </div>
  );
}
