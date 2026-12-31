# Dink Yard: pickleball court booking (MVP POC)

One pickleball court (still being built, no photos yet). Client side books hourly slots; admin side runs the schedule.
Web only, mobile-first, installable to the phone home screen (PWA). No database yet: everything lives in
`lib/store.ts` (zustand persisted to localStorage). Supabase comes later; keep all data access going through the store actions.

## Stack
Next.js 16.2 App Router (READ `node_modules/next/dist/docs/` before using any Next API: this version has breaking changes),
React 19, TypeScript strict, Tailwind v4 (tokens in `app/globals.css` `@theme`), zustand, GSAP + ScrollTrigger, Lenis,
three + @react-three/fiber v9 + @react-three/drei v10, lucide-react icons, date-fns available.

## Shared files (read, do not restructure; additive changes only and say so in your report)
- `lib/types.ts` domain model · `lib/schedule.ts` pure slot/price helpers · `lib/store.ts` store + `useHydrated()` ·
  `lib/brand.ts` name/currency · `components/ui/Button.tsx` (`Button`, `LinkButton`, `buttonClass`).
- Store is `skipHydration`; any component reading it must call `useHydrated()` and render a skeleton until true.

## Design language
- Palette (Tailwind classes): `ink`, `ink-2`, `court`, `court-deep`, `turf`, `turf-deep`, `optic` (ball yellow, the ONE accent:
  CTAs, selection, focus), `optic-deep`, `paper`, `paper-2`, `line`, `muted`, `danger`, `ok`.
- Type: `font-display` (Barlow Condensed, uppercase, tight tracking, big) for headings/numbers; `font-sans` (Barlow) body.
- Vibrant, block-based, sporty but premium. Court geometry (lines, kitchen, net) is a recurring motif.
- Rules from the owner: NO instructions or helper sentences in the UI (show it by state), NO hover tooltips / `title` attributes, NO card sub-headers or grandiose marketing copy, NO redundant
  page title rows that repeat nav labels, NO emoji icons (lucide only). Copy is short, plain, human.
- Mobile-first: 375px first, 44px touch targets, thumb-reachable primary actions (sticky bottom bar on mobile), no horizontal scroll.
- Motion: purposeful, 150–300ms micro, 300–500ms transitions, transform/opacity only, honor `prefers-reduced-motion`.
- Currency PHP via `formatPeso`. Times via `formatHour` / `formatRange`.

## Routes
- `/` hero, the court in 3D, the week board, hours and facts. The ball runs down all of it.
- `/court` full-screen 3D court (views, night, rally, sizes)
- `/book`, `/my-bookings` player side · `/admin/*` owner side, no login by decision

## Cross-agent contracts
- `components/court/CourtPreview.tsx` (COURT owns) exports
  `export function CourtPreview(props: { className?: string; interactive?: boolean; autoRotate?: boolean; view?: CourtView; onViewChange?: (v: CourtView) => void })`
  and `export type CourtView = "overview" | "baseline" | "kitchen" | "player"`. It is a client component that is safe to
  render via `next/dynamic` with `ssr: false`, fills its parent box, and renders a static SVG fallback when WebGL is missing.
  Consumers import it with `dynamic(() => import("@/components/court/CourtPreview").then(m => m.CourtPreview), { ssr: false })`.
- `components/site/SiteNav.tsx` and `components/site/SiteFooter.tsx` (LANDING owns): `SiteNav` takes no props; links Home `/`,
  Court `/court`, My bookings `/my-bookings`, and a primary "Book" CTA to `/book`. Other client pages may import them.
