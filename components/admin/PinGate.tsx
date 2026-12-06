"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import { brand } from "@/lib/brand";
import { setUnlocked } from "./lib";

/** Demo lock only. Supabase Auth replaces this before real use. */
export function PinGate() {
  const [pin, setPin] = useState("");
  const [shake, setShake] = useState(0);
  const [error, setError] = useState(false);
  const busy = useRef(false);

  const pinRef = useRef("");

  const press = useCallback((d: string) => {
    if (busy.current || pinRef.current.length >= 4) return;
    setError(false);
    pinRef.current += d;
    const next = pinRef.current;
    setPin(next);
    if (next.length < 4) return;
    busy.current = true;
    if (next === brand.adminPin) {
      setTimeout(() => setUnlocked(true), 160);
    } else {
      setTimeout(() => {
        pinRef.current = "";
        setPin("");
        setShake((n) => n + 1);
        setError(true);
        busy.current = false;
      }, 140);
    }
  }, []);

  const back = useCallback(() => {
    if (busy.current) return;
    pinRef.current = pinRef.current.slice(0, -1);
    setPin(pinRef.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, back]);

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const keyCls =
    "grid size-[72px] cursor-pointer place-items-center rounded-full bg-paper/8 font-display text-[34px] font-semibold text-paper transition-[background-color,transform] duration-150 active:scale-95 active:bg-optic active:text-ink";

  return (
    <main className="grid min-h-dvh place-items-center bg-ink px-6 py-10 text-paper">
      <div className="flex w-full max-w-xs flex-col items-center">
        <p className="font-display text-3xl font-semibold uppercase tracking-wide">{brand.name} admin</p>
        <p className="mt-1 text-sm text-paper/60">Demo lock. Enter the 4-digit PIN.</p>

        <div key={shake} className={`mt-8 flex gap-4 ${shake ? "adm-shake" : ""}`} aria-live="polite">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`size-4 rounded-full border-2 transition-colors duration-150 ${
                error ? "border-danger bg-danger" : i < pin.length ? "border-optic bg-optic" : "border-paper/40"
              }`}
            />
          ))}
        </div>
        <p className={`mt-3 h-5 text-sm font-medium text-danger ${error ? "" : "invisible"}`}>Wrong PIN. Try again.</p>

        <div className="mt-4 grid grid-cols-3 gap-x-5 gap-y-4">
          {keys.map((k) => (
            <button key={k} onClick={() => press(k)} className={keyCls} aria-label={k}>
              {k}
            </button>
          ))}
          <span aria-hidden />
          <button onClick={() => press("0")} className={keyCls} aria-label="0">
            0
          </button>
          <button
            onClick={back}
            aria-label="Delete"
            className="grid size-[72px] cursor-pointer place-items-center rounded-full text-paper/70 transition-transform active:scale-95"
          >
            <Delete size={26} />
          </button>
        </div>
      </div>
    </main>
  );
}
