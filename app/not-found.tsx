import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/Button";
import { SiteNav } from "@/components/site/SiteNav";
import { BALL_IMG } from "@/lib/img";

export const metadata: Metadata = { title: "Page not found" };

/** The ball landed past the line. */
export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh grid-rows-[1fr_auto_minmax(15rem,0.62fr)] bg-court text-paper">
      <SiteNav />
      <div className="mx-auto flex w-full max-w-6xl items-end px-4 pt-28">
        <h1 className="font-display text-[clamp(9rem,46vw,24rem)] font-bold uppercase leading-[0.74] tracking-tight">Out</h1>
      </div>
      <div aria-hidden className="mt-[clamp(1.25rem,4vw,2.5rem)] h-2 bg-paper sm:h-3" />
      <div className="relative bg-turf">
        <div className="mx-auto flex h-full max-w-6xl items-start justify-between gap-6 px-4 pt-10">
          <div>
            <p className="text-lg">There is no page here.</p>
            <LinkButton href="/" className="mt-5">
              Back to the court
            </LinkButton>
          </div>
          <div aria-hidden className="relative mr-2 mt-1 w-24 shrink-0 sm:mr-16 sm:w-36">
            <div className="absolute -bottom-2 left-[18%] h-5 w-full rounded-[50%] bg-ink/45 blur-[7px]" />
            {/* eslint-disable-next-line @next/next/no-img-element -- static export, already sized */}
            <img src={BALL_IMG} width={288} height={288} alt="" className="relative w-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
