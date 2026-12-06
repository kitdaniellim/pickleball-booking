"use client";

import type { RefObject } from "react";
import { Banknote, CreditCard, Minus, Plus, Smartphone } from "lucide-react";
import { formatPhone } from "./phone";
import { PAYMENT_OPTIONS } from "./payment-options";

export interface Details {
  name: string;
  phone: string;
  players: number;
  notes: string;
}

export interface DetailErrors {
  name: string | null;
  phone: string | null;
}

interface Props {
  value: Details;
  errors: DetailErrors;
  showErrors: boolean;
  maxPlayers: number;
  nameRef: RefObject<HTMLInputElement | null>;
  phoneRef: RefObject<HTMLInputElement | null>;
  onChange: (patch: Partial<Details>) => void;
  onBlurField: (f: "name" | "phone") => void;
  touched: { name: boolean; phone: boolean };
}

const inputCls =
  "min-h-12 w-full rounded-xl bg-white px-4 text-base text-ink ring-1 ring-inset ring-line outline-none transition-shadow placeholder:text-muted/60 focus:ring-2 focus:ring-ink";

function Field({ label, error, children, htmlFor }: { label: string; error: string | null; children: React.ReactNode; htmlFor: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      {children}
      <p id={`${htmlFor}-msg`} role={error ? "alert" : undefined} className={`mt-1.5 min-h-5 text-sm ${error ? "text-danger" : "text-transparent"}`}>
        {error ?? " "}
      </p>
    </div>
  );
}

const ICONS = { onsite: Banknote, gcash: Smartphone, card: CreditCard } as const;

export function DetailsForm({ value, errors, showErrors, maxPlayers, nameRef, phoneRef, onChange, onBlurField, touched }: Props) {
  const nameErr = (showErrors || touched.name) && errors.name ? errors.name : null;
  const phoneErr = (showErrors || touched.phone) && errors.phone ? errors.phone : null;
  return (
    <div className="space-y-1">
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="bk-name" error={nameErr}>
          <input
            id="bk-name"
            ref={nameRef}
            value={value.name}
            autoComplete="name"
            placeholder="Juan dela Cruz"
            aria-invalid={!!nameErr}
            aria-describedby="bk-name-msg"
            onChange={(e) => onChange({ name: e.target.value })}
            onBlur={() => onBlurField("name")}
            className={`${inputCls} ${nameErr ? "ring-2 ring-danger" : ""}`}
          />
        </Field>
        <Field label="Mobile number" htmlFor="bk-phone" error={phoneErr}>
          <input
            id="bk-phone"
            ref={phoneRef}
            value={value.phone}
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            placeholder="09XX XXX XXXX"
            aria-invalid={!!phoneErr}
            aria-describedby="bk-phone-msg"
            onChange={(e) => onChange({ phone: formatPhone(e.target.value) })}
            onBlur={() => onBlurField("phone")}
            className={`${inputCls} ${phoneErr ? "ring-2 ring-danger" : ""}`}
          />
        </Field>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl bg-white p-2 pl-4 ring-1 ring-inset ring-line">
        <div>
          <p id="bk-players" className="text-sm font-semibold">
            Players
          </p>
          <p className="text-xs text-muted">Up to {maxPlayers}</p>
        </div>
        <div role="group" aria-labelledby="bk-players" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="One fewer player"
            disabled={value.players <= 1}
            onClick={() => onChange({ players: value.players - 1 })}
            className="flex size-11 items-center justify-center rounded-full bg-paper-2 transition-transform active:scale-90 disabled:opacity-40"
          >
            <Minus className="size-5" aria-hidden />
          </button>
          <span className="w-9 text-center font-display text-3xl font-bold leading-none" aria-live="polite">
            {value.players}
          </span>
          <button
            type="button"
            aria-label="One more player"
            disabled={value.players >= maxPlayers}
            onClick={() => onChange({ players: value.players + 1 })}
            className="flex size-11 items-center justify-center rounded-full bg-paper-2 transition-transform active:scale-90 disabled:opacity-40"
          >
            <Plus className="size-5" aria-hidden />
          </button>
        </div>
      </div>

      <div className="pt-4">
        <label htmlFor="bk-notes" className="mb-1.5 block text-sm font-semibold">
          Notes <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id="bk-notes"
          value={value.notes}
          maxLength={200}
          rows={2}
          placeholder="Anything the court should know"
          onChange={(e) => onChange({ notes: e.target.value })}
          className={`${inputCls} resize-none py-3`}
        />
      </div>

      <div className="pt-4">
        <p id="bk-pay" className="mb-1.5 text-sm font-semibold">
          Payment
        </p>
        <div role="radiogroup" aria-labelledby="bk-pay" className="grid gap-2 sm:grid-cols-3">
          {PAYMENT_OPTIONS.map((o) => {
            const Icon = ICONS[o.id];
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={o.enabled}
                disabled={!o.enabled}
                className={`flex min-h-14 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left ring-1 ring-inset transition-colors ${
                  o.enabled ? "bg-white ring-2 ring-ink" : "bg-transparent text-muted ring-line"
                } disabled:cursor-not-allowed`}
              >
                <Icon className="size-5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-tight">{o.label}</span>
                  {o.enabled && <span className="mt-0.5 block text-xs leading-snug text-muted">{o.note}</span>}
                </span>
                {!o.enabled && <span className="rounded-full bg-paper-2 px-2 py-1 text-[11px] font-bold uppercase tracking-wide">Soon</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
