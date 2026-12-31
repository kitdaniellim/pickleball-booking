"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"]), a[href], input, select, textarea';

/** The element itself, or its replacement carrying the same data-key. */
function current(el: HTMLElement | null) {
  if (!el || el.isConnected) return el;
  return el.dataset.key ? document.querySelector<HTMLElement>(`[data-key="${el.dataset.key}"]`) : null;
}

/** Bottom sheet on phones, right drawer on desktop. Slides with transform only. */
export function Sheet({
  open,
  onClose,
  label,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  /** small line beside the close button */
  title?: ReactNode;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  if (open && !mounted) setMounted(true);

  // Ring whatever opened the sheet while it is up, and hand focus back to it on close.
  // Declared before the effect that moves focus into the panel.
  const source = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    source.current = active instanceof HTMLElement && active !== document.body ? active : null;
    source.current?.setAttribute("data-sheet-source", "");
    return () => {
      const el = current(source.current);
      (el ?? document.getElementById("main"))?.focus({ preventScroll: true });
      setTimeout(() => el?.removeAttribute("data-sheet-source"), 500);
    };
  }, [open]);

  // Cancel then Undo re-creates the row or block: ring the new one.
  useEffect(() => {
    if (!open || !source.current || source.current.isConnected) return;
    const el = current(source.current);
    if (!el) return;
    el.setAttribute("data-sheet-source", "");
    source.current = el;
  });

  // Back closes the sheet before it leaves the page: one extra history entry while a sheet is up.
  // The entry keeps Next's own state, so the router treats it as the same page.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    if (!window.history.state?.adminSheet) window.history.pushState({ ...window.history.state, adminSheet: true }, "");
    const onPop = () => {
      if (!window.history.state?.adminSheet) close.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // closed by the button, Escape or the backdrop: take our entry back off
      if (window.history.state?.adminSheet) window.history.back();
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => {
        setVisible(true);
        panel.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(raf);
    }
    const t = setTimeout(() => {
      setVisible(false);
      setMounted(false);
    }, 280);
    return () => clearTimeout(t);
  }, [open]);

  // Escape closes. Tab stays inside the sheet, plus any toast action so Undo can be reached.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !panel.current) return;
      const items = [
        ...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE),
        ...document.querySelectorAll<HTMLElement>('.ui-toast button:not([tabindex="-1"])'),
      ];
      if (!items.length) return;
      e.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = at === -1 ? (e.shiftKey ? items.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + items.length) % items.length;
      items[next].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  const shown = open && visible;

  return (
    <div className="fixed inset-0 z-[var(--z-sheet)]" role="presentation" data-admin-sheet={open ? "" : undefined}>
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-ink/45 transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}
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
        <div className="flex shrink-0 items-center justify-between gap-3 pl-5 pr-3 pt-1 md:pt-3">
          <p className="text-sm font-medium tabular-nums text-muted">{title}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-11 cursor-pointer place-items-center rounded-full text-ink hover:bg-ink/5"
          >
            <X size={22} aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1">{children}</div>
      </div>
    </div>
  );
}
