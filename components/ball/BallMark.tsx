/** Small pickleball glyph used by the nav and footer. Same geometry as the app icons. */
export function BallMark({ className = "h-7 w-7" }: { className?: string }) {
  const holes: Array<[number, number]> = [
    [16, 9], [11, 12], [21, 12], [8, 17], [16, 16], [24, 17], [12, 22], [20, 22], [16, 25],
  ];
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="15" fill="#dcf34a" />
      <circle cx="16" cy="16" r="14.25" fill="none" stroke="#0c1a2b" strokeOpacity="0.25" strokeWidth="1.5" />
      {holes.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" fill="#0c1a2b" fillOpacity="0.7" />
      ))}
    </svg>
  );
}
