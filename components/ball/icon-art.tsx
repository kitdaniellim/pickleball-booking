/** Shared artwork for the generated app icons (next/og ImageResponse). Ball on a court-line field. */
const HOLES: Array<[number, number]> = [
  [0, -0.62], [-0.4, -0.38], [0.4, -0.38], [-0.66, 0.02], [0, -0.06], [0.66, 0.02], [-0.42, 0.44], [0.42, 0.44], [0, 0.66],
  [-0.2, 0.2], [0.22, 0.22], [-0.2, -0.24],
];

export function IconArt({ size, ball = 0.56 }: { size: number; ball?: number }) {
  const R = (size * ball) / 2;
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} xmlns="http://www.w3.org/2000/svg">
      <rect width={size} height={size} fill="#0c1a2b" />
      <g stroke="#f4f2ea" strokeOpacity="0.14" strokeWidth={size * 0.012} fill="none">
        <line x1="0" y1={size * 0.78} x2={size} y2={size * 0.78} />
        <line x1="0" y1={size * 0.9} x2={size} y2={size * 0.9} />
        <line x1={c} y1={size * 0.78} x2={c} y2={size} />
      </g>
      <ellipse cx={c} cy={c + R * 1.02} rx={R * 0.9} ry={R * 0.16} fill="#000" fillOpacity="0.35" />
      <circle cx={c} cy={c} r={R} fill="#dcf34a" />
      <circle cx={c} cy={c} r={R * 0.95} fill="none" stroke="#0c1a2b" strokeOpacity="0.22" strokeWidth={R * 0.08} />
      {HOLES.map(([x, y]) => (
        <circle key={`${x}${y}`} cx={c + x * R * 0.82} cy={c + y * R * 0.82} r={R * 0.1} fill="#0c1a2b" fillOpacity="0.72" />
      ))}
    </svg>
  );
}
