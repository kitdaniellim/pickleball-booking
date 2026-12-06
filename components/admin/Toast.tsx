"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";

type Tone = "ok" | "error";
interface ToastItem {
  id: number;
  msg: string;
  tone: Tone;
}

const ToastCtx = createContext<(msg: string, tone?: Tone) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const push = useCallback((msg: string, tone: Tone = "ok") => {
    const id = ++seq.current;
    setItems((cur) => [...cur.slice(-2), { id, msg, tone }]);
    setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), 2800);
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[var(--z-toast)] flex flex-col items-center gap-2 px-4 md:bottom-6 md:top-auto"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className="adm-toast pointer-events-auto flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-[15px] font-medium text-paper shadow-lg"
          >
            {t.tone === "ok" ? (
              <CircleCheck size={18} className="text-optic" aria-hidden />
            ) : (
              <CircleAlert size={18} className="text-danger" aria-hidden />
            )}
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
