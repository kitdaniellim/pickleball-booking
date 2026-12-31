"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";

const HOLD_MS = 900;

/*
 * The fill is a progress bar, not travel, so it keeps its timing under reduced motion
 * (the global reduced-motion rule would otherwise make it look finished at once).
 */
const CSS = `
.adm-hold .adm-hold-fill { clip-path: inset(0 100% 0 0); transition: clip-path 180ms ease-out !important; }
.adm-hold[data-held] .adm-hold-fill { clip-path: inset(0 0 0 0); transition: clip-path ${HOLD_MS}ms linear !important; }
`;

/** For what can't be undone: fires only after being held, by pointer, Enter or Space. A click does nothing. */
export function HoldButton({ onHeld, children }: { onHeld: () => void; children: ReactNode }) {
  const [held, setHeld] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stop = () => {
    clearTimeout(timer.current);
    setHeld(false);
  };
  const start = () => {
    clearTimeout(timer.current);
    setHeld(true);
    timer.current = setTimeout(() => {
      setHeld(false);
      onHeld();
    }, HOLD_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const isKey = (e: KeyboardEvent) => e.key === "Enter" || e.key === " ";

  return (
    <>
      <style>{CSS}</style>
      <button
        type="button"
        data-held={held || undefined}
        className={buttonClass("danger", "md", "adm-hold relative touch-manipulation overflow-hidden [-webkit-touch-callout:none]")}
        onPointerDown={(e) => e.button === 0 && start()}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onBlur={stop}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === "Escape") return stop();
          if (!isKey(e)) return;
          e.preventDefault();
          if (!e.repeat) start();
        }}
        onKeyUp={(e) => {
          if (!isKey(e)) return;
          e.preventDefault();
          stop();
        }}
      >
        <span className="inline-flex items-center gap-2">{children}</span>
        <span aria-hidden className="adm-hold-fill absolute inset-0 flex items-center justify-center gap-2 bg-danger text-white">
          {children}
        </span>
      </button>
    </>
  );
}
