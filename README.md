# Dink Yard: pickleball court booking (MVP)

A proof of concept for a single pickleball court: players book hourly slots, the owner runs the schedule.
Web only and mobile first; it can be added to a phone's home screen.

**Live demo:** https://kitdaniellim.github.io/pickleball-booking/

## What's in it
- **Client view:** landing page with a scroll-driven pickleball, a 3D preview of the court (still being built, so no photos yet),
  a booking flow (date → time → details → ticket with calendar file), and My bookings with cancel.
- **Admin view** (button in the top bar): today's timeline, bookings list with paid/cancel actions and CSV export,
  a week schedule to block time, and settings for hours, rates and limits.
- Payment is "pay at the court" for now. GCash and card are shown as coming soon.

## Demo notes
- There is no database yet. Bookings are saved in your own browser, so the admin view only shows bookings
  made in the same browser. Sample bookings are included and refresh themselves.
- There is no login in this demo. The admin view is open to anyone with the link.

## Run it locally
```bash
npm install
npm run dev
```

## Stack
Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, zustand, three.js via @react-three/fiber, GSAP + Lenis.
Planned backend: Supabase (Postgres, Auth, Realtime).
