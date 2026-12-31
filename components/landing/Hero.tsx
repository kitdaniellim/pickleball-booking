import { brand } from "@/lib/brand";
import { BookNext } from "./BookNext";
import { FromPrice } from "./FromPrice";
import { HeroCourt } from "./HeroCourt";

export function Hero() {
  return (
    <section className="relative isolate flex [--h1:clamp(4rem,19vw,8rem)] lg:[--h1:clamp(5.5rem,9vw,9rem)] min-h-svh flex-col overflow-hidden bg-ink text-paper lg:min-h-[max(100svh,44rem)]">
      {/* wide screens: the picture starts where the headline ends (4em of it), whatever the width */}
      <HeroCourt className="absolute -z-10 hidden lg:left-[calc(max(1rem,50%-36rem)+4.15*var(--h1))] lg:top-[4.75rem] lg:block lg:w-[min(56rem,64vw)]" />
      <div className="mx-auto w-full max-w-6xl px-4 pt-28 sm:pt-32 lg:pt-[clamp(8rem,20vh,11rem)] xl:px-0">
        <h1 className="font-display text-[length:var(--h1)] font-bold uppercase leading-[0.84] tracking-tight">
          One court.
          <br />
          Your hour.
        </h1>
        <p className="mt-5 text-lg text-paper/85 sm:text-xl">
          Pickleball in {brand.city}, from <FromPrice /> an hour.
        </p>
        <BookNext className="mt-7" />
      </div>
      {/* phones and tablets: it hangs from the button down, behind the paddle */}
      <div className="relative -z-10 h-0 lg:hidden">
        <HeroCourt className="absolute left-[-3.9rem] top-1 w-[36rem] sm:left-auto sm:right-[-3rem] sm:w-[44rem]" />
      </div>
      {/* The overlay canvas draws the paddle here. Pressing it bats the ball into the air. */}
      <div data-ball-paddle className="relative mx-auto min-h-[15rem] w-full max-w-6xl flex-1">
        <button type="button" data-ball-tap aria-label="Bat the ball" className="absolute inset-y-0 left-0 w-3/5 max-w-[26rem] cursor-pointer rounded-3xl lg:w-3/5 lg:max-w-none" />
      </div>
    </section>
  );
}
