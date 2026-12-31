const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const src = (w: number, ext: string) => `${base}/img/court-night-${w}.${ext} ${w}w`;

/**
 * The court at night, photographed from the same 3D model as the live preview (tools/court-still).
 * The floodlights strike once on arrival; with reduced motion they are simply on.
 */
export function HeroCourt({ className = "" }: { className?: string }) {
  // 576px wide on phones; asking for 480 keeps a 2x phone on the 960 file, which is what keeps first paint quick
  const sizes = "(min-width: 1024px) 860px, 480px";
  return (
    <picture className={`hero-court pointer-events-none block select-none ${className}`}>
      <source type="image/avif" srcSet={`${src(960, "avif")}, ${src(1400, "avif")}`} sizes={sizes} />
      <img
        src={`${base}/img/court-night-960.webp`}
        srcSet={`${src(960, "webp")}, ${src(1400, "webp")}`}
        sizes={sizes}
        width={1400}
        height={1310}
        alt=""
        fetchPriority="high"
        draggable={false}
        className="h-auto w-full"
      />
    </picture>
  );
}
