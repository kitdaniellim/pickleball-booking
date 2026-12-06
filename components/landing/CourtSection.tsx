"use client";

import dynamic from "next/dynamic";
import { LinkButton } from "@/components/ui/Button";

const CourtPreview = dynamic(() => import("@/components/court/CourtPreview").then((m) => m.CourtPreview), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-court-deep" />,
});

export function CourtSection() {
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
          data-ball-anchor
          className="mt-8 aspect-[16/10] w-full overflow-hidden rounded-[1.25rem] bg-court-deep ring-1 ring-paper/20"
        >
          <CourtPreview className="h-full w-full" autoRotate />
        </div>
      </div>
    </section>
  );
}
