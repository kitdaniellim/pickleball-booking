import type { PaymentMethod } from "@/lib/types";

/** Payment methods shown on /book. Flip `enabled` to true to turn one on (the store still records "onsite" until payments are wired). */
export interface PaymentOption {
  id: PaymentMethod;
  label: string;
  enabled: boolean;
}

export const PAYMENT_OPTIONS: PaymentOption[] = [
  { id: "onsite", label: "Pay at the court", enabled: true },
  { id: "gcash", label: "GCash", enabled: false },
  { id: "card", label: "Card", enabled: false },
];

export const DEFAULT_PAYMENT: PaymentMethod = "onsite";
