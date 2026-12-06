"use client";

import { useState } from "react";
import { Ban, ChevronDown, Lock, Wrench } from "lucide-react";
import { formatHour, formatPeso } from "@/lib/schedule";
import type { Slot } from "@/lib/types";

export interface Selection {
  start: number;
  hours: number;
}

const GROUPS = [
  { key: "morning", label: "Morning", match: (h: number) => h < 12 },
  { key: "afternoon", label: "Afternoon", match: (h: number) => h >= 12 && h < 17 },
  { key: "evening", label: "Evening", match: (h: number) => h >= 17 },
];

const COLS = 4;

const STATE_LABEL: Record<Slot["state"], string> = { open: "Open", booked: "Booked", blocked: "Closed", past: "Passed" };

function StateIcon({ state }: { state: Slot["state"] }) {
  const cls = "size-3.5 shrink-0";
  if (state === "booked") return <Lock className={cls} aria-hidden />;
  if (state === "blocked") return <Wrench className={cls} aria-hidden />;
  return <Ban className={cls} aria-hidden />;
}

interface Props {
  slots: Slot[];
  selection: Selection | null;
  onPick: (hour: number) => void;
}

export function TimeGrid({ slots, selection, onPick }: Props) {
  const [showPast, setShowPast] = useState(false);
  const past = slots.filter((s) => s.state === "past");
  const live = past.length ? slots.filter((s) => s.state !== "past") : slots;
  const inRange = (h: number) => !!selection && h >= selection.start && h < selection.start + selection.hours;

  return (
    <div className="space-y-5">
      {past.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={showPast}
            onClick={() => setShowPast((v) => !v)}
            className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-muted transition-colors active:bg-ink/5"
          >
            <span>
              Earlier today · {past.length} {past.length === 1 ? "slot" : "slots"} passed
            </span>
            <ChevronDown className={`size-4 transition-transform duration-200 ${showPast ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {showPast && (
            <p className="mt-1 text-sm text-muted">{past.map((s) => formatHour(s.hour)).join(" · ")}</p>
          )}
        </div>
      )}
      {past.length > 0 && !live.length && <p className="text-sm text-muted">Nothing left today. Pick another day.</p>}
      {GROUPS.map((g) => {
        const list = live.filter((s) => g.match(s.hour));
        if (!list.length) return null;
        return (
          <div key={g.key} role="group" aria-label={g.label}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{g.label}</p>
            <div className="grid grid-cols-4 gap-1.5">
              {list.map((s, i) => {
                const selected = inRange(s.hour);
                const open = s.state === "open";
                const next = list[i + 1];
                const prev = list[i - 1];
                const bridgeRight = selected && !!next && inRange(next.hour) && i % COLS !== COLS - 1;
                const bridgeLeft = selected && !!prev && inRange(prev.hour) && i % COLS !== 0;
                const delay = selected && selection ? `${Math.min(s.hour - selection.start, 3) * 45}ms` : "0ms";
                const stateCls = selected
                  ? "bg-optic text-ink ring-optic-deep shadow-[0_8px_18px_-10px_rgba(120,140,0,0.9)]"
                  : open
                    ? "bg-white text-ink ring-line hover:ring-ink/40"
                    : "bg-paper-2 text-muted ring-line [background-image:repeating-linear-gradient(135deg,transparent_0_6px,rgba(12,26,43,0.06)_6px_8px)]";
                return (
                  <div key={s.hour} className="relative">
                    <button
                      type="button"
                      disabled={!open}
                      aria-pressed={open ? selected : undefined}
                      aria-label={`${formatHour(s.hour)}, ${selected ? "selected, " : ""}${STATE_LABEL[s.state]}${open ? `, ${formatPeso(s.price)}${s.peak ? ", peak" : ""}` : ""}`}
                      onClick={() => onPick(s.hour)}
                      style={{ transitionDelay: delay }}
                      className={`relative flex h-[64px] w-full flex-col items-start justify-between rounded-xl px-2.5 py-2 text-left ring-1 ring-inset transition-[background-color,box-shadow,border-radius,transform] duration-300 ease-out enabled:active:scale-[0.96] disabled:cursor-not-allowed ${stateCls} ${bridgeRight ? "rounded-r-none" : ""} ${bridgeLeft ? "rounded-l-none" : ""}`}
                    >
                      <span className={`font-display text-[19px] font-bold leading-none ${!open && !selected ? "line-through decoration-1" : ""}`}>
                        {formatHour(s.hour)}
                      </span>
                      {open || selected ? (
                        <span className="flex w-full items-center gap-1 text-xs font-medium leading-none">
                          <span>{formatPeso(s.price)}</span>
                          {s.peak && (
                            <span className={`ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide ${selected ? "bg-ink text-optic" : "bg-ink/8 text-ink-2"}`}>
                              Peak
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs font-medium leading-none">
                          <StateIcon state={s.state} />
                          {STATE_LABEL[s.state]}
                        </span>
                      )}
                    </button>
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute inset-y-0 -right-1.5 z-10 w-1.5 origin-left bg-optic transition-transform duration-300 ease-out ${bridgeRight ? "scale-x-100" : "scale-x-0"}`}
                      style={{ transitionDelay: delay }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
