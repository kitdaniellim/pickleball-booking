"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Rotate3d, Ruler } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { SiteNav } from "@/components/site/SiteNav";
import { CourtSkeleton } from "@/components/court/CourtSkeleton";
import { ViewSwitcher } from "@/components/court/ViewSwitcher";
import type { CourtView } from "@/components/court/courtData";
import { useHydrated, useStore } from "@/lib/store";
import { formatHour } from "@/lib/schedule";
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
      className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-[15px] font-semibold ring-1 ring-inset transition-[background-color,color,transform] duration-200 ease-out active:scale-[0.97] ${
        on ? "bg-ink text-optic ring-ink" : "bg-transparent text-ink ring-ink/20 hover:bg-ink/5"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function Facts() {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const hours = hydrated ? `${formatHour(settings.openHour)} to ${formatHour(settings.closeHour)}, daily` : "Loading";
  const rows: [string, string][] = [
    ["Court", "20 × 44 ft, one regulation pickleball court"],
    ["Surface", "Blue hard court, darker kitchen, green run-off"],
    ["Lights", "4 LED poles for evening play"],
    ["Open", hours],
  ];
  return (
    <div>
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-4 py-3">
            <dt className="w-16 shrink-0 font-display text-sm font-semibold uppercase tracking-wide text-muted">{k}</dt>
            <dd className={k === "Open" && !hydrated ? "text-muted" : ""}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">
        Under construction, photos soon. This 3D view is a preview of the layout.
      </p>
    </div>
  );
}

export default function CourtPage() {
  const [view, setView] = useState<CourtView>("overview");
  const [labels, setLabels] = useState(false);
  const [rally, setRally] = useState(true);

  return (
    <main className="min-h-dvh bg-paper lg:grid lg:h-dvh lg:grid-cols-[1fr_400px] lg:overflow-hidden">
      <SiteNav />
      <div className="relative h-[calc(100dvh-12.5rem)] min-h-[320px] bg-ink lg:h-full">
        <CourtPreview className="h-full w-full" interactive autoRotate view={view} onViewChange={setView} showLabels={labels} rally={rally} />
      </div>
      <aside className="lg:overflow-y-auto lg:border-l lg:border-line">
        <div className="space-y-3 rounded-t-3xl bg-paper p-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-lg:-mt-5 max-lg:relative lg:p-6 lg:pt-24">
          <ViewSwitcher value={view} onChange={setView} />
          <div className="flex flex-wrap gap-2">
            <Toggle on={labels} onClick={() => setLabels((v) => !v)} icon={<Ruler size={18} aria-hidden />}>
              Labels
            </Toggle>
            <Toggle on={rally} onClick={() => setRally((v) => !v)} icon={<Rotate3d size={18} aria-hidden />}>
              Rally
            </Toggle>
            <LinkButton href="/book" className="min-w-40 flex-1">
              Book this court
            </LinkButton>
          </div>
        </div>
        <div className="px-4 pb-10 pt-4 lg:px-6">
          <Facts />
          <p className="mt-4 text-sm text-muted">{brand.name}, {brand.city}</p>
        </div>
      </aside>
    </main>
  );
}
