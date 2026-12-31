/**
 * A number whose digits each roll in their own column, units first, 40ms apart. Pass the already
 * formatted text ("₱1,200"): digits roll, everything else stays put. Screen readers get plain text.
 * Pure CSS transitions, so a change half-way through a roll just redirects it.
 */
const DIGITS = "0123456789";

export function Odometer({ value, className = "" }: { value: string; className?: string }) {
  const chars = [...value];
  const digitsAfter = (i: number) => chars.slice(i + 1).filter((c) => DIGITS.includes(c)).length;
  return (
    <span className={`inline-flex tabular-nums ${className}`}>
      <span className="sr-only">{value}</span>
      <span aria-hidden className="inline-flex leading-none">
        {chars.map((c, i) => {
          // key by position from the right, so 900 -> 1,200 keeps the same units column
          const key = chars.length - i;
          if (!DIGITS.includes(c)) return <span key={`${key}${c}`}>{c}</span>;
          return (
            <span key={key} className="relative inline-block h-[1em] overflow-hidden">
              <span className="invisible">0</span>
              <span
                className="absolute inset-x-0 top-0 flex flex-col items-center transition-transform duration-[420ms] ease-[var(--ease-out-quint)]"
                style={{ transform: `translateY(-${Number(c)}em)`, transitionDelay: `${digitsAfter(i) * 40}ms` }}
              >
                {[...DIGITS].map((d) => (
                  <span key={d} className="block h-[1em] leading-none">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
