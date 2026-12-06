import Link from "next/link";
import { brand } from "@/lib/brand";
import { buttonClass } from "@/components/ui/Button";
import { HeroCourt } from "./HeroCourt";
import { NextOpenCard } from "./NextOpenCard";

export function Hero() {
  return (
    <section className="relative isolate flex min-h-svh flex-col overflow-hidden bg-ink text-paper">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 pt-28 sm:pt-32 lg:grid-cols-[1.15fr_1fr] lg:gap-6 lg:pt-36">
        <div>
          <p className="font-display text-lg font-semibold uppercase tracking-[0.18em] text-optic">
            {brand.name} <span className="text-paper/40">/</span> {brand.city}
          </p>
          <h1 className="mt-3 max-w-3xl font-display text-[clamp(3.6rem,15.5vw,9.5rem)] font-bold uppercase leading-[0.86] tracking-tight lg:text-[clamp(5rem,8.6vw,8.5rem)]">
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
        <div className="relative lg:min-h-[34rem]">
          <HeroCourt className="absolute inset-0 hidden lg:block" />
          <NextOpenCard className="relative lg:absolute lg:bottom-10 lg:left-2 lg:w-[22rem]" />
        </div>
      </div>
      {/* paddle stage: the ball canvas draws the paddle here; the faint baseline is the serve floor */}
      <div data-ball-paddle aria-hidden className="relative mx-auto min-h-[200px] w-full max-w-6xl flex-1">
        <span data-ball-floor className="absolute inset-x-4 bottom-9 h-px bg-paper/20" />
      </div>
    </section>
  );
}
