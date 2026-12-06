"use client";

import { CalendarDays, Clock3, Loader2 } from "lucide-react";
import { formatPeso, formatRange } from "@/lib/schedule";
import { Button } from "@/components/ui/Button";
import { shortDate } from "./dates";
import type { ISODate } from "@/lib/types";

export interface BreakdownLine {
  label: string;
  hours: number;
  rate: number;
}

export interface SummaryProps {
  date: ISODate;
  start: number | null;
  hours: number;
  total: number;
  lines: BreakdownLine[];
  actionLabel: string;
  actionDisabled: boolean;
  busy: boolean;
  error: string | null;
  onAction: () => void;
}

/** Disabled = quiet outline on the dark surface (not dimmed yellow). Local override; Button stays untouched. */
const DISABLED =
  "disabled:bg-transparent! disabled:text-paper/55! disabled:opacity-100! disabled:shadow-none! disabled:ring-1 disabled:ring-inset disabled:ring-paper/25";

function Action({ p, full }: { p: SummaryProps; full?: boolean }) {
  return (
    <Button size="lg" disabled={p.actionDisabled || p.busy} onClick={p.onAction} className={`${full ? "w-full" : "shrink-0 px-6"} ${DISABLED}`}>
      {p.busy && <Loader2 className="size-5 animate-spin" aria-hidden />}
      {p.busy ? "Booking" : p.actionLabel}
    </Button>
  );
}

/** Desktop: sticky side card. */
export function SummaryCard(p: SummaryProps) {
  const has = p.start !== null;
  return (
    <div className="rounded-[1.5rem] bg-ink p-6 text-paper shadow-[0_24px_50px_-28px_rgba(12,26,43,0.9)]">
      <div className="space-y-3 text-[15px]">
        <p className="flex items-center gap-3">
          <CalendarDays className="size-5 text-optic" aria-hidden />
          <span className="font-semibold">{shortDate(p.date)}</span>
        </p>
        <p className="flex items-center gap-3">
          <Clock3 className="size-5 text-optic" aria-hidden />
          <span className={has ? "font-semibold" : "text-paper/60"}>{has ? `${formatRange(p.start!, p.hours)} · ${p.hours} h` : "No time chosen yet"}</span>
        </p>
      </div>

      <div className="my-5 min-h-[56px] space-y-1.5 border-t border-dashed border-paper/20 pt-4 text-sm text-paper/75">
        {has ? (
          p.lines.map((l) => (
            <div key={l.label} className="flex justify-between">
              <span>
                {l.hours} h {l.label} × {formatPeso(l.rate)}
              </span>
              <span>{formatPeso(l.hours * l.rate)}</span>
            </div>
          ))
        ) : (
          <p>Prices show once you pick a slot.</p>
        )}
      </div>

      <div className="mb-5 flex items-end justify-between">
        <span className="text-sm text-paper/70">Total</span>
        <span className={`font-display text-5xl font-bold leading-none ${has ? "text-optic" : "text-paper/40"}`}>{has ? formatPeso(p.total) : "—"}</span>
      </div>
      <p className={`min-h-5 text-sm text-[#ffb4a6] ${p.error ? "mb-3" : ""}`} role={p.error ? "alert" : undefined}>
        {p.error}
      </p>
      <Action p={p} full />
      <p className="mt-3 text-center text-xs text-paper/60">Pay at the court. No card needed.</p>
    </div>
  );
}

/** Mobile: fixed bottom bar. */
export function SummaryBar(p: SummaryProps) {
  const has = p.start !== null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[var(--z-nav)] rounded-t-[1.5rem] bg-ink px-4 pt-3 text-paper shadow-[0_-18px_40px_-20px_rgba(12,26,43,0.8)] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {p.error && (
        <p role="alert" className="mb-2 rounded-lg bg-danger/25 px-3 py-2 text-sm text-[#ffd2c9]">
          {p.error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] leading-tight text-paper/75">
            {shortDate(p.date)}
            {has ? ` · ${formatRange(p.start!, p.hours)}` : ""}
          </p>
          <p className="flex items-baseline gap-2">
            <span className={`font-display text-[32px] font-bold leading-none ${has ? "text-optic" : "text-paper/40"}`}>{has ? formatPeso(p.total) : "—"}</span>
            {has && <span className="text-[13px] text-paper/70">{p.hours} h</span>}
          </p>
        </div>
        <Action p={p} />
      </div>
    </div>
  );
}
