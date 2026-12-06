/** Philippine mobile numbers: 09XX XXX XXXX (11 digits). Also accepts +63 9XX XXX XXXX. */

export function phoneDigits(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("63") && d.length >= 12) d = "0" + d.slice(2);
  return d.slice(0, 11);
}

export function formatPhone(raw: string): string {
  const d = phoneDigits(raw);
  const parts = [d.slice(0, 4), d.slice(4, 7), d.slice(7, 11)].filter(Boolean);
  return parts.join(" ");
}

/** Returns a friendly error, or null when valid. */
export function phoneError(raw: string): string | null {
  const d = phoneDigits(raw);
  if (!d) return "Enter your mobile number so the court can reach you.";
  if (!d.startsWith("09")) return "Use a PH mobile number that starts with 09.";
  if (d.length < 11) return `Almost there. ${11 - d.length} more digit${11 - d.length === 1 ? "" : "s"} to go.`;
  return null;
}
