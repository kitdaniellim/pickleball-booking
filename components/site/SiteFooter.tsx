import Link from "next/link";
import { brand } from "@/lib/brand";
import { BallMark } from "@/components/ball/BallMark";

export function SiteFooter() {
  return (
    <footer className="relative bg-ink px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-14 text-paper">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xs">
          <div className="flex items-center gap-2">
            <BallMark className="h-8 w-8" />
            <span className="font-display text-2xl font-bold uppercase tracking-wide">{brand.name}</span>
          </div>
          <p className="mt-3 text-paper/70">
            {brand.city}. {brand.address}.
          </p>
        </div>
        <ul className="flex flex-col gap-1 text-paper/80">
          {[
            ["Book a slot", "/book"],
            ["Court preview", "/court"],
            ["My bookings", "/my-bookings"],
          ].map(([label, href]) => (
            <li key={href}>
              <Link href={href} className="flex min-h-11 items-center hover:text-optic">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <p className="mx-auto mt-10 max-w-6xl text-sm text-paper/50">
        &copy; {new Date().getFullYear()} {brand.name}. Pay at the court for now.
      </p>
    </footer>
  );
}
