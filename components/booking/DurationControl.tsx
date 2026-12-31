"use client";

import { useState } from "react";
import { Lock } from "lucide-react";

export interface DurationProps {
  maxHours: number;
  /** longest bookable run from the chosen start; 0 when nothing is chosen */
  available: number;
  value: number;
  onChange: (hours: number) => void;
}

/** Lives inside the dark summary, next to the total it changes. Folds away when no time is chosen. */
export function DurationControl({ maxHours, available, value, onChange }: DurationProps) {
  const open = available > 0;
  // keep showing the last real choice while the panel folds shut
  const [last, setLast] = useState({ available, value });
  if (open && (last.available !== available || last.value !== value)) setLast({ available, value });
  const shown = open ? { available, value } : last;
  const options = Array.from({ length: maxHours }, (_, i) => i + 1);

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.min(available, Math.max(1, value + step));
    onChange(next);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")[next - 1]?.focus();
  };

  return (
    <div
      inert={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-[280ms] ease-[var(--ease-out-quint)] ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
    >
      <div className="@container -mx-1.5 min-h-0 overflow-hidden px-1.5">
        <div
          role="radiogroup"
          aria-label="Duration"
          onKeyDown={onKey}
          className="relative my-1 grid rounded-full bg-paper/10 p-0.5"
          style={{ gridTemplateColumns: `repeat(${maxHours}, minmax(0, 1fr))` }}
        >
          <span
            aria-hidden
            className="absolute inset-y-0.5 left-0.5 rounded-full bg-paper transition-transform duration-300 ease-[var(--ease-out-quint)]"
            style={{ width: `calc((100% - 0.25rem) / ${maxHours})`, transform: `translateX(${(Math.max(shown.value, 1) - 1) * 100}%)` }}
          />
          {options.map((n) => {
            const ok = n <= shown.available;
            const active = n === shown.value;
            const name = `${n} ${n === 1 ? "hour" : "hours"}`;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={ok ? name : `${name}, not available`}
                tabIndex={active ? 0 : -1}
                disabled={!ok}
                onClick={() => onChange(n)}
                className={`relative z-10 flex min-h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-1 text-[15px] font-semibold tabular-nums transition-[color,scale] duration-200 enabled:active:scale-[0.96] disabled:cursor-not-allowed ${
                  active ? "text-ink" : ok ? "text-paper" : "text-paper/45"
                }`}
              >
                {!ok && <Lock className="size-3.5 shrink-0" aria-hidden />}
                {n} <span className="hidden @min-[17rem]:inline">{n === 1 ? "hour" : "hours"}</span>
                <span className="-ml-0.5 @min-[17rem]:hidden">h</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
