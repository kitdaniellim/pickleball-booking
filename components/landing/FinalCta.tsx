import { BookNext } from "./BookNext";
import { OpenHours } from "./OpenHours";

const facts: [string, string][] = [
  ["Pay", "Cash at the court. GCash and cards soon."],
  ["Bring", "Your paddle, court shoes, water. Balls are here."],
  ["Cancel", "Up to 2 hours before."],
];

export function FinalCta() {
  return (
    <section className="relative isolate overflow-hidden bg-court-deep px-4 pb-20 pt-14 text-paper sm:pb-24 sm:pt-24">
      <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-10 lg:grid-cols-[1.1fr_1fr] lg:items-start">
        <h2 className="font-display text-[clamp(3.4rem,14vw,7rem)] font-bold uppercase leading-[0.86] tracking-tight">
          <OpenHours />
          <br />
          every day
        </h2>
        <dl data-ball-anchor className="border-t-2 border-paper lg:row-span-2">
          {facts.map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-5 border-b border-paper/20 py-4">
              <dt className="w-20 shrink-0 font-display text-2xl font-bold uppercase leading-none">{k}</dt>
              <dd className="text-pretty text-lg text-paper/85">{v}</dd>
            </div>
          ))}
        </dl>
        <div data-ball-anchor="rest" className="mt-14 w-full sm:w-fit lg:mt-20">
          <BookNext className="w-full sm:w-[21rem]" />
        </div>
      </div>
    </section>
  );
}
