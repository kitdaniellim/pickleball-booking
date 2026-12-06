import { COURT_L, COURT_W, KITCHEN, LINE_W, SURROUND_L, SURROUND_W } from "@/components/court/courtData";

/**
 * Top-down court in the court palette, tilted in CSS perspective. Plain SVG; lines draw in once
 * (pathLength-normalised dash), static under reduced motion.
 */
export function HeroCourt({ className = "" }: { className?: string }) {
  const ox = (SURROUND_W - COURT_W) / 2;
  const oy = (SURROUND_L - COURT_L) / 2;
  const cy = SURROUND_L / 2;
  const cx = SURROUND_W / 2;
  const x1 = ox + COURT_W;
  const y1 = oy + COURT_L;
  return (
    <div aria-hidden className={`hero-court-persp ${className}`}>
      <style>{`
        .hero-court-persp{perspective:1400px}
        .hero-court-tilt{transform:rotateX(50deg) rotateZ(-26deg);transform-style:preserve-3d;transform-origin:50% 50%}
        .hero-court-line{stroke-dasharray:1;stroke-dashoffset:0}
        @media (prefers-reduced-motion:no-preference){
          .hero-court-line{animation:hero-court-draw 560ms cubic-bezier(.22,1,.36,1) both}
          .hero-court-fill{animation:hero-court-fade 360ms ease-out both}
        }
        @keyframes hero-court-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
        @keyframes hero-court-fade{from{opacity:0}to{opacity:1}}
      `}</style>
      <div className="hero-court-tilt mx-auto h-full w-full">
        <svg viewBox={`0 0 ${SURROUND_W} ${SURROUND_L}`} className="h-full w-full overflow-visible" fill="none">
          <g className="hero-court-fill">
            <rect width={SURROUND_W} height={SURROUND_L} rx={1.2} fill="#2e7a57" />
            <rect x={ox} y={oy} width={COURT_W} height={COURT_L} fill="#1f4f8f" />
            <rect x={ox} y={cy - KITCHEN} width={COURT_W} height={KITCHEN * 2} fill="#173c6e" />
          </g>
          <g stroke="#fff" strokeWidth={LINE_W * 1.6} strokeLinecap="square">
            <path className="hero-court-line" pathLength={1} d={`M${ox} ${oy}H${x1}V${y1}H${ox}Z`} />
            <path className="hero-court-line" pathLength={1} d={`M${ox} ${cy - KITCHEN}H${x1}`} />
            <path className="hero-court-line" pathLength={1} d={`M${ox} ${cy + KITCHEN}H${x1}`} />
            <path className="hero-court-line" pathLength={1} d={`M${cx} ${oy}V${cy - KITCHEN}`} />
            <path className="hero-court-line" pathLength={1} d={`M${cx} ${cy + KITCHEN}V${y1}`} />
          </g>
          <g className="hero-court-fill">
            <rect x={ox - 1} y={cy - 0.2} width={COURT_W + 2} height={0.4} fill="#0c1a2b" opacity={0.9} />
            <circle cx={ox - 1} cy={cy} r={0.5} fill="#0c1a2b" />
            <circle cx={x1 + 1} cy={cy} r={0.5} fill="#0c1a2b" />
          </g>
        </svg>
      </div>
    </div>
  );
}
