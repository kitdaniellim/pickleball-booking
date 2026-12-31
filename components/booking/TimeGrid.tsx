"use client";

import { useLayoutEffect, useRef, useState } from "react";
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

  // 4, 3 or 2 across depending on text size and width: read it back so the range pill knows where rows end
  const root = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(4);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const count = () => {
      const grid = el.querySelector("[data-slots]");
      if (grid) setCols(getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    };
    count();
    const ro = new ResizeObserver(count);
    ro.observe(el);
    return () => ro.disconnect();
  }, [live.length]);

  return (
    <div ref={root} className="@container space-y-5">
      {past.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={showPast}
            onClick={() => setShowPast((v) => !v)}
            className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-muted transition-colors active:bg-ink/5"
          >
            <span>
              Earlier today · {past.length} passed
            </span>
            <ChevronDown className={`size-4 transition-transform duration-200 ${showPast ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {showPast && (
            <p className="mt-1 text-sm text-muted">{past.map((s) => formatHour(s.hour)).join(" · ")}</p>
          )}
        </div>
      )}
      {past.length > 0 && !live.length && <p className="text-sm text-muted">Nothing left today</p>}
      {GROUPS.map((g) => {
        const list = live.filter((s) => g.match(s.hour));
        if (!list.length) return null;
        return (
          <div key={g.key} role="group" aria-label={g.label}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{g.label}</h3>
            <div data-slots className="grid grid-cols-2 gap-1.5 @min-[14rem]:grid-cols-3 @min-[17.5rem]:grid-cols-4">
              {list.map((s, i) => {
                const selected = inRange(s.hour);
                const open = s.state === "open";
                const next = list[i + 1];
                // one pill: flat wherever the range carries on, even onto the next row
                const joinLeft = selected && s.hour > selection!.start;
                const joinRight = selected && s.hour < selection!.start + selection!.hours - 1;
                const bridge = joinRight && !!next && i % cols !== cols - 1;
                const delay = selected ? `${Math.min(s.hour - selection!.start, 3) * 45}ms` : "0ms";
                const stateCls = selected
                  ? "bg-optic text-ink ring-transparent"
                  : open
                    ? "bg-white text-ink ring-line hover:ring-ink/40"
                    : "bg-paper-2 text-muted ring-line [background-image:repeating-linear-gradient(135deg,transparent_0_6px,rgba(12,26,43,0.06)_6px_8px)]";
                const radius = selected ? `${joinLeft ? "rounded-l-none" : "rounded-l-[1.25rem]"} ${joinRight ? "rounded-r-none" : "rounded-r-[1.25rem]"}` : "rounded-xl";
                return (
                  <div key={s.hour} className="relative">
                    <button
                      type="button"
                      data-hour={s.hour}
                      disabled={!open}
                      aria-pressed={open ? selected : undefined}
                      aria-label={`${formatHour(s.hour)}, ${selected ? "selected, " : ""}${STATE_LABEL[s.state]}${open ? `, ${formatPeso(s.price)}${s.peak ? ", peak" : ""}` : ""}`}
                      onClick={() => onPick(s.hour)}
                      // the press itself is never delayed
                      style={{ transitionDelay: `${delay}, ${delay}, 0ms` }}
                      className={`relative flex h-full min-h-[64px] w-full cursor-pointer flex-col items-start justify-between px-1 py-2 text-left tabular-nums min-[360px]:px-1.5 min-[390px]:px-2 ring-1 ring-inset transition-[background-color,border-radius,scale] duration-[250ms,250ms,120ms] ease-out enabled:active:scale-[0.96] disabled:cursor-not-allowed ${radius} ${stateCls}`}
                    >
                      <span className={`whitespace-nowrap font-display text-[16px] font-bold leading-none tracking-tight min-[360px]:text-[18px] ${!open && !selected ? "line-through decoration-1" : ""}`}>
                        {formatHour(s.hour)}
                      </span>
                      {open || selected ? (
                        <span className="flex w-full flex-wrap items-center gap-0.5 text-xs font-medium leading-none min-[390px]:gap-1">
                          <span>{formatPeso(s.price)}</span>
                          {s.peak && (
                            <span className={`ml-auto rounded-full px-1 py-0.5 text-[9px] font-bold uppercase leading-none min-[390px]:px-1.5 min-[390px]:text-[10px] min-[390px]:tracking-wide ${selected ? "bg-ink text-optic" : "bg-ink/8 text-ink-2"}`}>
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
                      className={`pointer-events-none absolute inset-y-0 -right-[calc(0.375rem+1px)] z-10 w-[calc(0.375rem+2px)] origin-left bg-optic transition-transform duration-300 ease-out ${bridge ? "scale-x-100" : "scale-x-0"}`}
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
