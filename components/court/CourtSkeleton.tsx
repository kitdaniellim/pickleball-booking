/** Lightweight court-line skeleton shown while the 3D chunk loads. No three imports, safe to import anywhere. */
export function CourtSkeleton({ className = "" }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center overflow-hidden bg-ink ${className}`} aria-hidden>
      <svg viewBox="0 0 100 100" className="h-[78%] w-auto max-w-[80%] animate-pulse text-paper/45" fill="none" stroke="currentColor" strokeWidth={1.2}>
        <rect x="14" y="6" width="72" height="88" />
        <line x1="14" y1="50" x2="86" y2="50" strokeWidth={2} />
        <line x1="14" y1="31" x2="86" y2="31" />
        <line x1="14" y1="69" x2="86" y2="69" />
        <line x1="50" y1="6" x2="50" y2="31" />
        <line x1="50" y1="69" x2="50" y2="94" />
      </svg>
    </div>
  );
}
