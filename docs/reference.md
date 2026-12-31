# Dink Yard: reference

## Where things are
- **Scroll ball and paddle** `components/ball/`: `ball-path.ts` simulates the route once per layout (floors are `[data-ball-anchor]`
  elements, the last one is `data-ball-anchor="rest"`); `pose.ts` holds real sizes and the paddle pose; `gear-3d.ts` is the 3D pair
  (the ball is a ray-traced hollow shell in one shader, the paddle a small three.js model); `ball-render.ts` has the flat versions that
  paint first and stay when WebGL is missing or data saver is on; `BallStage.tsx` composites everything into one 2D canvas.
  Up to the landing on the last button the ball follows the scroll; after it, the hops run on their own clock.
- A floor receives a `ball-hit` event (`detail: { x, pow }`) when the ball lands on it. The week board uses it for the ripple.
- `[data-ball-tap]` in the hero bats the ball up; `pock.ts` makes the sound (only ever after a press).
- **Court** `components/court/CourtScene.tsx`: `Lighting` handles day and night. With no `night` prop it follows the time in Cebu.
- **Shared** `components/ui/Odometer.tsx` (rolling digits), `components/ui/Toast.tsx` (stack, Undo), `lib/next-open.ts` (soonest open hour).

## Pictures made from the models
Not part of the build. Bundle with esbuild, open the page in Chrome, call the function, save the data URL, export with `sharp`.
- `tools/court-still/still.tsx`: `shoot({ w: 1100, h: 900, target: [0, 1, 0], theta: -0.47, phi: 1.0, r: 120, fov: 27 })` at 3x, trimmed,
  gives `public/img/court-night-{960,1400}.{avif,webp}`.
- `tools/gear-still/still.ts`: `ball(288, 1.1, [0.02, 0.06, 0.2])` gives `public/img/ball.webp`; `hand(...)` is the paddle in `app/opengraph-image.jpg`.

## Deploy
Push to `main` runs `.github/workflows/deploy-pages.yml`. The address comes from the Pages step (`PAGES_BASE_PATH`, `PAGES_ORIGIN`), not from code.
To build it locally: `GITHUB_PAGES=true PAGES_BASE_PATH=/pickleball-booking PAGES_ORIGIN=https://<user>.github.io npm run build`.

## State log
- 2026-12-06: HEAD b2b139c on main, 8 commits, no remote, not deployed (runs locally on :3300). Data is localStorage only. Open: per-device data, stale demo seed, cancel-rule copy mismatch, UI polish pass pending.
- 2026-12-06 17:20: Uncommitted on top of e37fc10: Manila clock, demo auto-refresh, per-number booking cap (admin setting), FAQ cancel copy, /book past-slot fold + neutral disabled CTA + em-dash total, hero court + Next-open card, lazy 3D on landing, admin Today pill. tsc/eslint/build green. Open: Supabase decision.
- 2026-12-28 (shipped 2027-01-01): real 3D ball and paddle, floodlit hero, home cut to four sections with a one-week board, court day/night,
  booking and admin craft passes (Undo, rolling totals, summary-to-ticket morph), share picture, 404. The old landing sections are deleted.
- 2027-01-01: Decision: stay browser-only (localStorage) for the demo, Supabase later. Until then owner and players see different bookings and an hour can be double-booked.
