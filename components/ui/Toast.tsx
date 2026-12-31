"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";

type Tone = "ok" | "error";

export interface ToastOptions {
  tone?: Tone;
  /** one action, e.g. { label: "Undo", onClick } */
  action?: { label: string; onClick: () => void };
  /** ms before it leaves by itself */
  duration?: number;
}

interface ToastItem {
  id: number;
  msg: string;
  tone: Tone;
  action?: ToastOptions["action"];
  duration: number;
}

type Push = (msg: string, opts?: Tone | ToastOptions) => void;

const ToastCtx = createContext<Push>(() => {});
export const useToast = () => useContext(ToastCtx);

const KEEP = 3;

/**
 * Notices pile up: the newest sits in front, older ones shrink behind it. Hovering or focusing the
 * pile spreads it out and stops the clock. Pages with a bottom bar set --toast-gap to clear it.
 */
export function ToastProvider({ children, gap }: { children: ReactNode; gap?: string }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [open, setOpen] = useState(false);
  const seq = useRef(0);

  const drop = useCallback((id: number) => setItems((cur) => cur.filter((t) => t.id !== id)), []);

  const push = useCallback<Push>((msg, opts) => {
    const o: ToastOptions = typeof opts === "string" ? { tone: opts } : (opts ?? {});
    const id = ++seq.current;
    setItems((cur) => [{ id, msg, tone: o.tone ?? "ok", action: o.action, duration: o.duration ?? (o.action ? 7000 : 2800) }, ...cur].slice(0, KEEP));
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        style={gap ? ({ "--toast-gap": gap } as React.CSSProperties) : undefined}
        className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--toast-gap,1rem)+env(safe-area-inset-bottom))] z-[var(--z-toast)] px-4 md:bottom-6"
      >
        <div
          onPointerEnter={() => setOpen(true)}
          onPointerLeave={() => setOpen(false)}
          onFocus={() => setOpen(true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
          className="relative mx-auto flex w-fit max-w-full flex-col items-center"
        >
          {items.map((t, i) => (
            <Notice key={t.id} item={t} index={i} open={open} onDone={drop} onAct={() => setOpen(false)} />
          ))}
        </div>
      </div>
    </ToastCtx.Provider>
  );
}

function Notice({ item: t, index, open, onDone, onAct }: { item: ToastItem; index: number; open: boolean; onDone: (id: number) => void; onAct: () => void }) {
  const left = useRef(t.duration);
  useEffect(() => {
    if (open) return; // reading the pile stops the clock
    const from = performance.now();
    const timer = setTimeout(() => onDone(t.id), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(900, left.current - (performance.now() - from));
    };
  }, [open, onDone, t.id]);

  const front = index === 0;
  return (
    <div
      className={`transition-[transform,opacity] duration-300 ease-[var(--ease-out-quint)] ${front ? "relative" : "absolute bottom-0"}`}
      style={{
        zIndex: 10 - index,
        transform: open ? `translateY(calc(-${index} * (100% + 0.5rem)))` : `translateY(-${index * 9}px) scale(${1 - index * 0.06})`,
        opacity: open || index < 2 ? 1 : 0.6,
      }}
    >
      <div className="ui-toast pointer-events-auto flex min-h-12 items-center gap-2.5 rounded-full bg-ink py-1 pl-4 pr-4 text-[15px] font-medium text-paper shadow-[0_2px_4px_rgb(0_0_0/.12),0_12px_28px_-8px_rgb(0_0_0/.4)] ring-1 ring-white/10 has-[button]:pr-1">
        {t.tone === "ok" ? <CircleCheck size={18} className="shrink-0 text-optic" aria-hidden /> : <CircleAlert size={18} className="shrink-0 text-[#ffb4a6]" aria-hidden />}
        <span>{t.msg}</span>
        {t.action && (
          <button
            type="button"
            tabIndex={front || open ? 0 : -1}
            onClick={() => {
              t.action?.onClick();
              onAct(); // the button goes away without a blur or pointerleave, so close the pile here
              onDone(t.id);
            }}
            className="min-h-11 cursor-pointer rounded-full px-4 font-semibold text-optic transition-colors hover:bg-white/10"
          >
            {t.action.label}
          </button>
        )}
      </div>
    </div>
  );
}
