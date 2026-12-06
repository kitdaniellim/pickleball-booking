import { COURT_L, COURT_W, KITCHEN, LINE_W, SURROUND_L, SURROUND_W } from "./courtData";

/** Static top-down court diagram (1 unit = 1 ft). Also the fallback when WebGL is unavailable. */
export function CourtDiagram({ className, highlight = null }: { className?: string; highlight?: "kitchen" | null }) {
  const ox = (SURROUND_W - COURT_W) / 2;
  const oy = (SURROUND_L - COURT_L) / 2;
  const cy = SURROUND_L / 2;
  const hl = highlight === "kitchen";
  const kitchenFill = hl ? "#2a63b3" : "#173c6e";
  const w = LINE_W;
  return (
    <svg
      viewBox={`0 0 ${SURROUND_W} ${SURROUND_L}`}
      className={className}
      role="img"
      aria-label="Top-down pickleball court diagram: 20 by 44 feet with a 7 foot non-volley zone each side of the net"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect width={SURROUND_W} height={SURROUND_L} rx={1.2} fill="#2e7a57" />
      <rect x={ox} y={oy} width={COURT_W} height={COURT_L} fill="#1f4f8f" />
      <rect x={ox} y={cy - KITCHEN} width={COURT_W} height={KITCHEN * 2} fill={kitchenFill} />
      <g fill="#fff">
        {/* sidelines + baselines */}
        <rect x={ox} y={oy} width={w} height={COURT_L} />
        <rect x={ox + COURT_W - w} y={oy} width={w} height={COURT_L} />
        <rect x={ox} y={oy} width={COURT_W} height={w} />
        <rect x={ox} y={oy + COURT_L - w} width={COURT_W} height={w} />
        {/* kitchen lines */}
        <rect x={ox} y={cy - KITCHEN - w / 2} width={COURT_W} height={w} />
        <rect x={ox} y={cy + KITCHEN - w / 2} width={COURT_W} height={w} />
        {/* centerlines */}
        <rect x={SURROUND_W / 2 - w / 2} y={oy} width={w} height={COURT_L / 2 - KITCHEN} />
        <rect x={SURROUND_W / 2 - w / 2} y={cy + KITCHEN} width={w} height={COURT_L / 2 - KITCHEN} />
      </g>
      {hl && (
        <rect
          x={ox}
          y={cy - KITCHEN}
          width={COURT_W}
          height={KITCHEN * 2}
          fill="none"
          stroke="#dcf34a"
          strokeWidth={0.35}
        />
      )}
      {/* net and posts */}
      <rect x={ox - 1} y={cy - 0.12} width={COURT_W + 2} height={0.24} fill="#0c1a2b" opacity={0.85} />
      <circle cx={ox - 1} cy={cy} r={0.35} fill="#0c1a2b" />
      <circle cx={ox + COURT_W + 1} cy={cy} r={0.35} fill="#0c1a2b" />
    </svg>
  );
}
