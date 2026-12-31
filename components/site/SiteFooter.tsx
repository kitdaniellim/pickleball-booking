import Link from "next/link";
import { brand } from "@/lib/brand";
import { BallMark } from "@/components/ball/BallMark";

const links: [string, string][] = [
  ["Court", "/court"],
  ["Book", "/book"],
  ["My bookings", "/my-bookings"],
];

export function SiteFooter() {
  return (
    <footer className="relative bg-ink px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-10 text-paper">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-10 gap-y-5">
        <div className="flex items-center gap-3">
          <BallMark className="h-9 w-9" />
          <div>
            <p className="font-display text-2xl font-bold uppercase leading-none tracking-wide">{brand.name}</p>
            <p className="mt-1 text-[15px] text-paper/70">{brand.city}, address soon</p>
          </div>
        </div>
        <ul className="-mx-3 flex text-[15px] text-paper/85">
          {links.map(([label, href]) => (
            <li key={href}>
              <Link href={href} className="flex min-h-11 items-center px-3 transition-colors hover:text-optic">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
