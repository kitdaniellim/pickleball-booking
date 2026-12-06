/** Top-down half court: the recurring line motif. Stroke inherits currentColor. */
export function CourtLines({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 400" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="3">
      <rect x="20" y="20" width="400" height="360" />
      <line x1="20" y1="140" x2="420" y2="140" />
      <line x1="220" y1="140" x2="220" y2="380" />
      <line x1="20" y1="20" x2="420" y2="20" strokeWidth="8" />
    </svg>
  );
}
