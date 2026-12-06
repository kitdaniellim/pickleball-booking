"use client";

interface Props {
  maxHours: number;
  /** longest bookable run from the chosen start; 0 when nothing is chosen */
  available: number;
  value: number;
  onChange: (hours: number) => void;
}

export function DurationControl({ maxHours, available, value, onChange }: Props) {
  const options = Array.from({ length: maxHours }, (_, i) => i + 1);
  const idle = available === 0;
  return (
    <div>
      <div
        role="radiogroup"
        aria-label="Duration"
        className="relative grid rounded-full bg-paper-2 p-1 ring-1 ring-inset ring-line"
        style={{ gridTemplateColumns: `repeat(${maxHours}, minmax(0, 1fr))` }}
      >
        <span
          aria-hidden
          className={`absolute inset-y-1 left-1 rounded-full bg-ink transition-[transform,opacity] duration-300 ease-out ${idle ? "opacity-0" : "opacity-100"}`}
          style={{ width: `calc((100% - 0.5rem) / ${maxHours})`, transform: `translateX(${(Math.max(value, 1) - 1) * 100}%)` }}
        />
        {options.map((n) => {
          const ok = n <= available;
          const active = !idle && n === value;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={!ok}
              onClick={() => onChange(n)}
              className={`relative z-10 min-h-11 rounded-full px-3 text-[15px] font-semibold transition-colors duration-200 disabled:cursor-not-allowed ${
                active ? "text-paper" : ok ? "text-ink" : "text-muted/50 line-through decoration-1"
              }`}
            >
              {n} {n === 1 ? "hour" : "hours"}
            </button>
          );
        })}
      </div>
      <p className="mt-2 min-h-5 text-sm text-muted" aria-live="polite">
        {idle ? "Pick a start time to choose how long." : available < maxHours ? `Up to ${available} ${available === 1 ? "hour" : "hours"} from this start. Something is booked after.` : " "}
      </p>
    </div>
  );
}
