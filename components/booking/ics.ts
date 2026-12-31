import { fromISODate, pad } from "@/lib/schedule";
import { brand } from "@/lib/brand";
import type { Booking } from "@/lib/types";

/** Manila has no DST (UTC+8), so converting the wall-clock hour to UTC is a fixed shift. */
function utcStamp(iso: string, hour: number) {
  const d = fromISODate(iso);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), hour - 8));
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00Z`;
}

const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

export function buildICS(b: Booking, courtName: string) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${brand.name}//Booking//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${b.id}@${brand.short.toLowerCase()}`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "")}`,
    `DTSTART:${utcStamp(b.date, b.startHour)}`,
    `DTEND:${utcStamp(b.date, b.startHour + b.hours)}`,
    `SUMMARY:${esc(`Pickleball at ${brand.name}`)}`,
    `LOCATION:${esc(`${courtName}, ${brand.name}, ${brand.city}`)}`,
    `DESCRIPTION:${esc(`Ref ${b.ref}. Pay at the court.`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}

export function downloadICS(b: Booking, courtName: string) {
  const blob = new Blob([buildICS(b, courtName)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${brand.short.toLowerCase()}-${b.ref}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
