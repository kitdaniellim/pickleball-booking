/** Philippine mobile numbers: 09XX XXX XXXX (11 digits), however they were typed (+63, 63, spaces, dashes). */

export function phoneDigits(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0063")) d = d.slice(2);
  if (d.startsWith("63") && d.length >= 11) return "0" + d.slice(2).replace(/^0/, "");
  if (d.length === 10 && d.startsWith("9")) return "0" + d;
  return d;
}

/** Tidy a complete number; leave anything else exactly as typed so it can be fixed. */
export function formatPhone(raw: string): string {
  const d = phoneDigits(raw);
  return /^09\d{9}$/.test(d) ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : raw;
}

const digits = (n: number) => `${n} digit${n === 1 ? "" : "s"}`;

/** Returns how to fix it, or null when valid. Each message fits on one line at 360px. */
export function phoneError(raw: string): string | null {
  const d = phoneDigits(raw);
  if (!d) return raw.trim() ? "Use digits, like 0917 123 4567." : "Add your mobile number, like 0917 123 4567.";
  if (!d.startsWith("09")) return "Start with 09 or +63 9.";
  if (d.length < 11) return `Add ${digits(11 - d.length)}.`;
  if (d.length > 11) return `Remove ${digits(d.length - 11)}.`;
  return null;
}
