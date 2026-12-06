import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { CourtLines } from "./CourtLines";

export function FinalCta() {
  return (
    <section className="relative isolate flex flex-col gap-20 overflow-hidden bg-court-deep px-4 pb-16 pt-20 text-paper sm:pb-20">
      <CourtLines className="absolute inset-0 -z-10 h-full w-full text-paper/[0.08]" />
      <div className="mx-auto w-full max-w-6xl">
        <h2 className="max-w-2xl font-display text-[clamp(3rem,12vw,7rem)] font-bold uppercase leading-[0.88] tracking-tight">
          The court is open. Take an hour.
        </h2>
      </div>
      <div className="mx-auto w-full max-w-6xl">
        <div data-ball-anchor="rest" className="w-full sm:w-fit">
          <Link href="/book" className={buttonClass("primary", "lg", "ball-press w-full sm:min-w-64")}>
            Book the court
          </Link>
        </div>
      </div>
    </section>
  );
}
