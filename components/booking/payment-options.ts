import type { PaymentMethod } from "@/lib/types";

/** Payment methods shown on /book. Flip `enabled` to true to turn one on (the store still records "onsite" until payments are wired). */
export interface PaymentOption {
  id: PaymentMethod;
  label: string;
  note: string;
  enabled: boolean;
}

export const PAYMENT_OPTIONS: PaymentOption[] = [
  { id: "onsite", label: "Pay at the court", note: "Settle in cash or on your phone when you arrive.", enabled: true },
  { id: "gcash", label: "GCash", note: "Soon", enabled: false },
  { id: "card", label: "Card", note: "Soon", enabled: false },
];

export const DEFAULT_PAYMENT: PaymentMethod = "onsite";
