"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronDown, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatHour } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { Settings } from "@/lib/types";
import { Toolbar } from "./Chips";
import { ORDER, clearDraft, toDraft, useSettingsDraft, type Draft, type Key } from "./draft";
import { HoldButton } from "./HoldButton";
import { useToast } from "./Toast";

type Errors = Partial<Record<Key, string>>;

function check(d: Draft): Errors {
  const n = (k: Key) => Number(d[k]);
  const whole = (k: Key) => Number.isInteger(n(k)) && n(k) >= 1;
  const e: Errors = {};
  if (!d.courtName.trim()) e.courtName = "Enter a court name";
  if (n("closeHour") <= n("openHour")) e.closeHour = `Pick a time after ${formatHour(n("openHour"))}`;
  if (!(n("offPeakRate") > 0)) e.offPeakRate = "Enter a price above 0";
  if (!(n("peakRate") > 0)) e.peakRate = "Enter a price above 0";
  if (n("peakEnd") <= n("peakStart")) e.peakEnd = `Pick a time after ${formatHour(n("peakStart"))}`;
  const open = n("closeHour") - n("openHour");
  if (!whole("maxHours")) e.maxHours = "Enter 1 or more";
  else if (open > 0 && n("maxHours") > open) e.maxHours = `Enter ${open} or less`;
  for (const k of ["bookingWindowDays", "maxPlayers", "maxActivePerPhone"] as const) if (!whole(k)) e[k] = "Enter 1 or more";
  return e;
}

export function SettingsView() {
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const resetDemoData = useStore((s) => s.resetDemoData);
  const toast = useToast();
  const { values: d, dirty, set: setValue } = useSettingsDraft();
  const [errors, setErrors] = useState<Errors>({});

  // Stored settings changed (save, reset, another tab): old errors no longer apply.
  const [from, setFrom] = useState(() => JSON.stringify(toDraft(settings)));
  const stored = JSON.stringify(toDraft(settings));
  if (from !== stored) {
    setFrom(stored);
    setErrors({});
  }

  const set = (k: Key, v: string) => {
    setValue(k, v);
    setErrors((cur) => ({ ...cur, [k]: undefined }));
  };
  // the bar is leaving, so its button can't keep focus
  const rest = () => document.getElementById("main")?.focus({ preventScroll: true });

  function discard() {
    clearDraft();
    setErrors({});
    rest();
  }

  function save(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!dirty) return;
    const form = ev.currentTarget;
    const e = check(d);
    flushSync(() => setErrors(e));
    const bad = ORDER.find((k) => e[k]);
    if (bad) {
      const el = form.querySelector<HTMLElement>(`[name="${bad}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "center" });
      return;
    }
    const patch = Object.fromEntries(ORDER.map((k) => [k, k === "courtName" ? d[k].trim() : Number(d[k])]));
    updateSettings(patch as unknown as Settings);
    clearDraft();
    rest();
    toast("Settings saved");
  }

  const control = (k: Key) =>
    `min-h-12 w-full rounded-xl bg-white text-base tabular-nums outline-none focus:ring-2 focus:ring-court ${
      errors[k] ? "ring-2 ring-danger" : "ring-1 ring-line"
    }`;
  const a11y = (k: Key) => ({ name: k, id: k, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `${k}-error` : undefined });

  const field = (k: Key, label: string, opts: { prefix?: string; hour?: [number, number]; text?: boolean } = {}) => (
    // label, control and error share rows with the neighbour, so controls stay level
    <div className="row-span-3 grid min-w-0 grid-rows-subgrid gap-y-0">
      <label htmlFor={k} className="self-end pb-1 text-[14px] font-medium leading-snug">
        {label}
      </label>
      <div className="relative">
        {opts.hour ? (
          <>
            <select {...a11y(k)} value={d[k]} onChange={(e) => set(k, e.target.value)} className={`${control(k)} cursor-pointer appearance-none pl-4 pr-9`}>
              {Array.from({ length: opts.hour[1] - opts.hour[0] + 1 }, (_, i) => opts.hour![0] + i).map((h) => (
                <option key={h} value={h}>
                  {formatHour(h)}
                </option>
              ))}
            </select>
            <ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          </>
        ) : (
          <>
            {opts.prefix && (
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden>
                {opts.prefix}
              </span>
            )}
            <input
              {...a11y(k)}
              value={d[k]}
              onChange={(e) => set(k, e.target.value)}
              inputMode={opts.text ? "text" : "numeric"}
              autoComplete="off"
              className={`${control(k)} pr-3 ${opts.prefix ? "pl-9" : "pl-4"}`}
            />
          </>
        )}
      </div>
      {errors[k] && (
        <p id={`${k}-error`} className="adm-rise mt-1 text-[13px] font-medium leading-snug text-danger">
          {errors[k]}
        </p>
      )}
    </div>
  );

  return (
    <div className={dirty ? "pb-20" : ""}>
      <h1 className="sr-only">Settings</h1>
      <Toolbar meta={dirty ? "Unsaved changes" : `${settings.courtName} · all saved`} />

      <form noValidate onSubmit={save} className="grid gap-4 lg:grid-cols-2">
        <Group title="Court">
          <div className="col-span-2 grid">{field("courtName", "Name", { text: true })}</div>
          {field("openHour", "Opens", { hour: [0, 23] })}
          {field("closeHour", "Closes", { hour: [1, 24] })}
        </Group>
        <Group title="Prices per hour">
          {field("offPeakRate", "Off-peak", { prefix: "₱" })}
          {field("peakRate", "Peak and weekends", { prefix: "₱" })}
          {field("peakStart", "Peak starts", { hour: [0, 23] })}
          {field("peakEnd", "Peak ends", { hour: [1, 24] })}
        </Group>
        <Group title="Limits" wide>
          {field("maxHours", "Hours per booking")}
          {field("bookingWindowDays", "Days bookable ahead")}
          {field("maxPlayers", "Players per booking")}
          {field("maxActivePerPhone", "Upcoming per number")}
        </Group>

        <div
          data-savebar
          data-bottom-bar={dirty || undefined}
          inert={!dirty}
          className={`fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-paper px-4 py-3 transition-[translate,visibility] duration-300 ease-[var(--ease-out-quint)] md:bottom-0 md:left-[76px] md:px-8 ${
            dirty ? "visible translate-y-0" : "invisible translate-y-[calc(100%+4rem)]"
          }`}
        >
          <div className="mx-auto max-w-5xl">
            <div className="grid grid-cols-2 gap-2.5 md:flex md:justify-end">
              <Button type="button" variant="ghost" onClick={discard}>
                Discard
              </Button>
              <Button type="submit">Save settings</Button>
            </div>
          </div>
        </div>
      </form>

      <div className="mt-10">
        <HoldButton
          onHeld={() => {
            resetDemoData();
            clearDraft();
            toast("Demo data reset");
          }}
        >
          <RotateCcw size={17} aria-hidden />
          Hold to reset demo data
        </HoldButton>
      </div>
    </div>
  );
}

/** `wide` takes the whole row on big screens, four fields across. */
function Group({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <fieldset className={`min-w-0 rounded-[var(--radius-card)] bg-white p-5 ring-1 ring-line ${wide ? "lg:col-span-2" : ""}`}>
      {/* floated so the legend sits inside the card instead of on its edge */}
      <legend className="float-left mb-3 w-full font-display text-xl font-semibold uppercase tracking-wide">{title}</legend>
      <div className={`clear-both grid grid-cols-2 gap-x-3 gap-y-4 ${wide ? "lg:grid-cols-4" : ""}`}>{children}</div>
    </fieldset>
  );
}
