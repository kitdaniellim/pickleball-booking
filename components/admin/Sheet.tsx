"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

/** Bottom sheet on phones, right drawer on desktop. Slides with transform only. */
export function Sheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => {
        setVisible(true);
        panel.current?.focus();
      });
      return () => cancelAnimationFrame(raf);
    }
    const t = setTimeout(() => {
      setVisible(false);
      setMounted(false);
    }, 280);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  const shown = open && visible;

  return (
    <div className="fixed inset-0 z-[var(--z-sheet)]" role="presentation">
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-ink/55 transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`absolute inset-x-0 bottom-0 flex max-h-[90dvh] flex-col rounded-t-3xl bg-paper shadow-2xl outline-none transition-[translate] duration-[380ms] ease-[var(--ease-out-quint)] md:inset-x-auto md:inset-y-0 md:right-0 md:max-h-none md:w-[440px] md:rounded-l-3xl md:rounded-tr-none ${
          shown ? "translate-y-0 md:translate-x-0" : "translate-y-full md:translate-x-full md:translate-y-0"
        }`}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line md:hidden" aria-hidden />
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 grid size-11 cursor-pointer place-items-center rounded-full text-ink hover:bg-ink/5"
        >
          <X size={22} />
        </button>
        <div className="overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">{children}</div>
      </div>
    </div>
  );
}
