import Link from "next/link";
import { brand } from "@/lib/brand";
import { buttonClass } from "@/components/ui/Button";
import { CourtLines } from "./CourtLines";

export function Hero() {
  return (
    <section className="relative isolate flex min-h-svh flex-col overflow-hidden bg-ink text-paper">
      <CourtLines className="absolute -right-24 top-10 -z-10 h-[34rem] w-[38rem] text-paper/[0.07] sm:right-0 sm:h-[44rem] sm:w-[50rem]" />
      <div className="mx-auto w-full max-w-6xl px-4 pt-28 sm:pt-40">
        <p className="font-display text-lg font-semibold uppercase tracking-[0.18em] text-optic">
          {brand.name} <span className="text-paper/40">/</span> {brand.city}
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-[clamp(3.6rem,15.5vw,9.5rem)] font-bold uppercase leading-[0.86] tracking-tight">
          {brand.tagline}
        </h1>
        <p className="mt-5 max-w-md text-lg text-paper/75">Book an hourly slot, show up and play. Pay at the court.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/book" className={buttonClass("primary", "lg")}>
            Book a slot
          </Link>
          <Link href="/court" className={buttonClass("dark", "lg", "ring-1 ring-inset ring-paper/25 hover:bg-paper/10")}>
            Preview the court
          </Link>
        </div>
      </div>
      {/* paddle stage: the ball canvas draws the paddle here */}
      <div data-ball-paddle aria-hidden className="mx-auto min-h-[240px] w-full max-w-6xl flex-1" />
      <div data-ball-anchor className="h-[6px] w-full bg-paper" />
    </section>
  );
}
