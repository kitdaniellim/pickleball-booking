"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Moon, Rotate3d, Ruler, Sun } from "lucide-react";
import { SiteNav } from "@/components/site/SiteNav";
import { CourtSkeleton } from "@/components/court/CourtSkeleton";
import { ViewSwitcher } from "@/components/court/ViewSwitcher";
import type { CourtView } from "@/components/court/courtData";
import { useClubNight } from "@/components/court/useClubNight";
import { BookNext } from "@/components/landing/BookNext";
import { OpenHours } from "@/components/landing/OpenHours";
import { brand } from "@/lib/brand";

const CourtPreview = dynamic(() => import("@/components/court/CourtPreview").then((m) => m.CourtPreview), {
  ssr: false,
  loading: () => <CourtSkeleton className="h-full w-full" />,
});

function Toggle({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-[15px] font-semibold ring-1 ring-inset transition-[background-color,color,transform] duration-200 ease-out active:scale-[0.97] ${
        on ? "bg-ink text-optic ring-ink" : "bg-transparent text-ink ring-ink/20 hover:bg-ink/5"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function Facts() {
  const rows: [string, React.ReactNode][] = [
    ["Court", "20 × 44 ft, full size"],
    ["Surface", "Hard court, blue on green"],
    ["Lights", "Four LED poles"],
    ["Open", <OpenHours key="h" />],
  ];
  return (
    <dl className="divide-y divide-line border-y border-line">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline gap-4 py-3">
          <dt className="w-20 shrink-0 font-display text-xl font-bold uppercase leading-none">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function CourtPage() {
  const [view, setView] = useState<CourtView>("overview");
  const [labels, setLabels] = useState(false);
  const [rally, setRally] = useState(true);
  const after = useClubNight(); // starts as it is outside right now
  const [lights, setLights] = useState<boolean | null>(null);
  const night = lights ?? after;

  return (
    <main id="main" className="min-h-dvh bg-paper lg:grid lg:h-dvh lg:grid-cols-[1fr_400px] lg:overflow-hidden">
      <SiteNav className="lg:right-[400px]" />
      <h1 className="sr-only">The court in 3D</h1>
      <div className="relative h-[calc(100dvh-13rem)] min-h-[300px] bg-ink lg:h-full">
        <CourtPreview className="h-full w-full" interactive autoRotate view={view} onViewChange={setView} showLabels={labels} rally={rally} night={night} />
      </div>
      <aside className="lg:overflow-y-auto lg:border-l lg:border-line">
        <div className="space-y-3 rounded-t-3xl bg-paper p-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-lg:relative max-lg:-mt-5 lg:p-6">
          <ViewSwitcher value={view} onChange={setView} />
          <div className="grid grid-cols-3 gap-2">
            <Toggle on={night} onClick={() => setLights(!night)} icon={night ? <Moon size={18} aria-hidden /> : <Sun size={18} aria-hidden />}>
              Night
            </Toggle>
            <Toggle on={rally} onClick={() => setRally((v) => !v)} icon={<Rotate3d size={18} aria-hidden />}>
              Rally
            </Toggle>
            <Toggle on={labels} onClick={() => setLabels((v) => !v)} icon={<Ruler size={18} aria-hidden />}>
              Sizes
            </Toggle>
          </div>
          <BookNext className="w-full" />
        </div>
        <div className="px-4 pb-10 pt-2 lg:px-6">
          <Facts />
          <p className="mt-4 text-[15px] text-muted">
            {brand.city}. Under construction, photos soon.
          </p>
        </div>
      </aside>
    </main>
  );
}
