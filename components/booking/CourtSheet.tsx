"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { Box, X } from "lucide-react";

const CourtPreview = dynamic(() => import("@/components/court/CourtPreview").then((m) => m.CourtPreview), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-court-deep/40" />,
});

/** "See the court" button plus a bottom sheet (mobile) / modal (desktop) with the 3D preview. */
export function CourtSheet({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 ring-inset ring-ink/20 transition-colors hover:bg-ink/5 active:scale-[0.97]"
      >
        <Box className="size-4" aria-hidden />
        See the court
      </button>
      <dialog
        ref={ref}
        onClose={onClose}
        onClick={(e) => e.target === ref.current && onClose()}
        aria-label="Court preview"
        className="m-0 mt-auto h-[78dvh] w-full max-w-none overflow-hidden rounded-t-[1.75rem] bg-ink p-0 text-paper opacity-0 transition-[opacity,translate,overlay,display] duration-300 ease-out [transition-behavior:allow-discrete] translate-y-8 backdrop:bg-ink/60 open:translate-y-0 open:opacity-100 starting:open:translate-y-8 starting:open:opacity-0 sm:m-auto sm:h-[70dvh] sm:max-w-3xl sm:rounded-[1.75rem]"
      >
        <div className="relative size-full">
          {open && <CourtPreview className="size-full" interactive autoRotate />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close court preview"
            className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full bg-ink/70 text-paper backdrop-blur transition-transform active:scale-90"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </dialog>
    </>
  );
}
