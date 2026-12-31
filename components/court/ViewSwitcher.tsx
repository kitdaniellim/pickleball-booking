"use client";

import { VIEWS, type CourtView } from "./courtData";

/** Segmented control for the four camera presets. `lg` = 44px touch targets. */
export function ViewSwitcher({
  value,
  onChange,
  size = "md",
  className = "",
  tone = "light",
}: {
  value: CourtView;
  onChange: (v: CourtView) => void;
  size?: "sm" | "md";
  className?: string;
  tone?: "light" | "dark";
}) {
  const track = tone === "dark" ? "bg-paper/15 backdrop-blur" : "bg-paper-2";
  const idle = tone === "dark" ? "text-paper" : "text-ink-2";
  return (
    <div role="radiogroup" aria-label="Camera view" className={`grid grid-cols-4 gap-1 rounded-full p-1 ${track} ${className}`}>
      {VIEWS.map((v) => {
        const on = v.id === value;
        return (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v.id)}
            className={`cursor-pointer rounded-full font-display font-semibold uppercase tracking-wide transition-[background-color,color,transform] duration-200 ease-out active:scale-[0.97] ${
              size === "md" ? "min-h-11 text-[15px] max-[330px]:text-[13px]" : "min-h-9 px-2 text-[13px]"
            } ${on ? "bg-ink text-optic" : `${idle} hover:bg-ink/10`}`}
          >
            {v.label}
          </button>
        );
      })}
    </div>
  );
}
