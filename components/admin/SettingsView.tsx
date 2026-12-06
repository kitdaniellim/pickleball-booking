"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatHour } from "@/lib/schedule";
import { useStore } from "@/lib/store";
import type { Settings } from "@/lib/types";
import { Toolbar } from "./Chips";
import { useToast } from "./Toast";

export function SettingsView() {
  const settings = useStore((s) => s.settings);
  // Remount the form whenever stored settings change (save, reset, other tab).
  return <SettingsForm key={JSON.stringify(settings)} settings={settings} />;
}

type Draft = Record<keyof Settings, string>;

function SettingsForm({ settings }: { settings: Settings }) {
  const updateSettings = useStore((s) => s.updateSettings);
  const resetDemoData = useStore((s) => s.resetDemoData);
  const toast = useToast();
  const [d, setD] = useState<Draft>(() => {
    const out = {} as Draft;
    (Object.keys(settings) as (keyof Settings)[]).forEach((k) => (out[k] = String(settings[k])));
    return out;
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Settings, string>>>({});
  const [confirmReset, setConfirmReset] = useState(false);

  const set = (k: keyof Settings, v: string) => {
    setD((cur) => ({ ...cur, [k]: v }));
    setErrors((cur) => ({ ...cur, [k]: undefined }));
  };
  const dirty = (Object.keys(settings) as (keyof Settings)[]).some((k) => String(settings[k]) !== d[k]);

  function save() {
    const n = (k: keyof Settings) => Number(d[k]);
    const e: Partial<Record<keyof Settings, string>> = {};
    if (!d.courtName.trim()) e.courtName = "Enter a name.";
    if (n("closeHour") <= n("openHour")) e.closeHour = "Must be after opening.";
    if (!(n("offPeakRate") > 0)) e.offPeakRate = "Must be above 0.";
    if (!(n("peakRate") > 0)) e.peakRate = "Must be above 0.";
    if (n("peakEnd") <= n("peakStart")) e.peakEnd = "Must be after peak start.";
    if (!Number.isInteger(n("maxHours")) || n("maxHours") < 1) e.maxHours = "At least 1.";
    else if (n("maxHours") > n("closeHour") - n("openHour")) e.maxHours = "Longer than open hours.";
    if (!Number.isInteger(n("bookingWindowDays")) || n("bookingWindowDays") < 1) e.bookingWindowDays = "At least 1 day.";
    if (!Number.isInteger(n("maxPlayers")) || n("maxPlayers") < 1) e.maxPlayers = "At least 1.";
    if (!Number.isInteger(n("maxActivePerPhone")) || n("maxActivePerPhone") < 1) e.maxActivePerPhone = "At least 1.";
    setErrors(e);
    if (Object.keys(e).length) {
      toast("Fix the highlighted fields", "error");
      return;
    }
    updateSettings({
      courtName: d.courtName.trim(),
      openHour: n("openHour"),
      closeHour: n("closeHour"),
      offPeakRate: n("offPeakRate"),
      peakRate: n("peakRate"),
      peakStart: n("peakStart"),
      peakEnd: n("peakEnd"),
      maxHours: n("maxHours"),
      bookingWindowDays: n("bookingWindowDays"),
      maxPlayers: n("maxPlayers"),
      maxActivePerPhone: n("maxActivePerPhone"),
    });
    toast("Settings saved");
  }

  const input =
    "min-h-12 w-full rounded-xl bg-white px-4 text-base ring-1 ring-line outline-none focus:ring-2 focus:ring-optic-deep";
  const field = (k: keyof Settings, label: string, opts?: { suffix?: string; hour?: [number, number] }) => (
    <label className="block">
      <span className="mb-1 block text-[14px] font-medium">{label}</span>
      {opts?.hour ? (
        <select value={d[k]} onChange={(e) => set(k, e.target.value)} className={`${input} cursor-pointer`}>
          {Array.from({ length: opts.hour[1] - opts.hour[0] + 1 }, (_, i) => opts.hour![0] + i).map((h) => (
            <option key={h} value={h}>
              {formatHour(h)}
            </option>
          ))}
        </select>
      ) : (
        <span className="relative block">
          <input
            value={d[k]}
            onChange={(e) => set(k, e.target.value)}
            inputMode={k === "courtName" ? "text" : "numeric"}
            aria-invalid={!!errors[k]}
            className={`${input} ${errors[k] ? "!ring-2 !ring-danger" : ""}`}
          />
          {opts?.suffix && (
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">{opts.suffix}</span>
          )}
        </span>
      )}
      {errors[k] && <span className="mt-1 block text-[13px] font-medium text-danger">{errors[k]}</span>}
    </label>
  );

  return (
    <div>
      <Toolbar meta={dirty ? "Unsaved changes" : `${settings.courtName} · all saved`} />

      <div className="grid gap-6 md:max-w-2xl">
        <section className="grid gap-4 rounded-[var(--radius-card)] bg-white p-5 ring-1 ring-line md:grid-cols-2">
          <div className="md:col-span-2">{field("courtName", "Court name")}</div>
          {field("openHour", "Opens", { hour: [0, 23] })}
          {field("closeHour", "Closes", { hour: [1, 24] })}
          {field("offPeakRate", "Off-peak rate", { suffix: "PHP / hr" })}
          {field("peakRate", "Peak rate", { suffix: "PHP / hr" })}
          {field("peakStart", "Peak starts", { hour: [0, 23] })}
          {field("peakEnd", "Peak ends", { hour: [1, 24] })}
          {field("maxHours", "Max hours per booking", { suffix: "hr" })}
          {field("bookingWindowDays", "Booking window", { suffix: "days" })}
          {field("maxPlayers", "Max players", { suffix: "players" })}
          {field("maxActivePerPhone", "Upcoming bookings per number", { suffix: "max" })}
          <p className="text-[13px] text-muted md:col-span-2">Weekends are peak all day. Changes apply to new bookings only.</p>
        </section>

        <div className="sticky bottom-[72px] z-10 -mx-4 bg-paper/92 px-4 py-3 backdrop-blur md:static md:mx-0 md:bg-transparent md:p-0">
          <Button size="lg" className="w-full md:w-auto" onClick={save} disabled={!dirty}>
            Save settings
          </Button>
        </div>

        <section className="rounded-[var(--radius-card)] bg-white p-5 ring-1 ring-line">
          <p className="text-[15px]">Reset demo data wipes every booking and block and restores the default settings.</p>
          {confirmReset ? (
            <div className="adm-rise mt-3 grid grid-cols-2 gap-2.5">
              <Button variant="ghost" onClick={() => setConfirmReset(false)}>
                Keep data
              </Button>
              <Button
                variant="dark"
                className="!bg-danger"
                onClick={() => {
                  resetDemoData();
                  toast("Demo data reset");
                }}
              >
                Yes, reset
              </Button>
            </div>
          ) : (
            <Button variant="danger" className="mt-3" onClick={() => setConfirmReset(true)}>
              <RotateCcw size={17} aria-hidden />
              Reset demo data
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}
