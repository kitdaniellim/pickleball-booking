"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Maximize2 } from "lucide-react";
import { CourtSkeleton } from "@/components/court/CourtSkeleton";

const CourtPreview = dynamic(() => import("@/components/court/CourtPreview").then((m) => m.CourtPreview), {
  ssr: false,
  loading: () => <CourtSkeleton className="h-full w-full" />,
});

/** The section is a court seen from above: green surround, painted white line, blue surface. */
export function CourtSection() {
  const boxRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  // The 3D scene mounts when the box is close to the screen, not before.
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section className="bg-turf p-2.5 text-paper sm:p-6">
      <div data-ball-anchor className="relative border-4 border-paper bg-court px-3 pb-3 pt-12 sm:border-[6px] sm:px-8 sm:pb-8 sm:pt-20">
        <span data-ball-anchor aria-hidden className="absolute inset-x-0 -bottom-1.5 block h-1.5" />
        <div className="mx-auto max-w-6xl">
          <div className="flex items-end justify-between gap-4 px-1">
            <h2 className="font-display text-[clamp(2.6rem,9vw,5rem)] font-bold uppercase leading-[0.9] tracking-tight">The court</h2>
            <p className="pb-1 text-right text-paper/85">Opening soon</p>
          </div>
          <div ref={boxRef} data-ball-anchor className="relative mt-5 aspect-[4/5] w-full overflow-hidden bg-court-deep sm:mt-7 sm:aspect-[16/9]">
            {near ? <CourtPreview className="h-full w-full" autoRotate /> : <CourtSkeleton className="h-full w-full" />}
            <Link
              href="/court"
              aria-label="Open the 3D court"
              className="absolute bottom-3 right-3 flex size-12 items-center justify-center rounded-full bg-ink text-optic transition-transform duration-200 active:scale-[0.94]"
            >
              <Maximize2 className="size-5" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
