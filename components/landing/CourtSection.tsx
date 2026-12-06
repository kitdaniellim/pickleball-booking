"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { CourtSkeleton } from "@/components/court/CourtSkeleton";

const CourtPreview = dynamic(() => import("@/components/court/CourtPreview").then((m) => m.CourtPreview), {
  ssr: false,
  loading: () => <CourtSkeleton className="h-full w-full" />,
});

export function CourtSection() {
  const boxRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  // Do not fetch the three.js chunk until the box is within ~200px of the viewport (the box sits just below the fold, so a 600px margin would fetch it at load).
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
    <section className="bg-court px-4 py-16 text-paper sm:py-24">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-[clamp(2.6rem,9vw,5rem)] font-bold uppercase leading-[0.9] tracking-tight">The court</h2>
            <p className="mt-3 max-w-md text-paper/80">
              Still being built. This is a 3D model, not a photo. Drag to look around.
            </p>
          </div>
          <LinkButton href="/court" variant="dark" className="self-start sm:self-auto">
            Open full preview
          </LinkButton>
        </div>
        <div
          ref={boxRef}
          data-ball-anchor
          className="mt-8 aspect-[16/10] w-full overflow-hidden rounded-[1.25rem] bg-court-deep ring-1 ring-paper/20"
        >
          {near ? <CourtPreview className="h-full w-full" autoRotate /> : <CourtSkeleton className="h-full w-full" />}
        </div>
      </div>
    </section>
  );
}
