# TechVue Sales

Internal sales employee management, activity planning, task assignment, calendar, and automated 90-minute reminder application for **TechVue**.

## Key Features
- **Unified Authentication**: Persistent Supabase Auth sessions (no routine daily logout), public registration disabled, mandatory first-login password change.
- **Role-Based Portals**:
  - **Admin**: Employee management (`TV001`+), multi-employee & all-staff task assignment, calendar oversight, reschedule approvals, reports, XLSX/CSV exports, working hours & holiday settings, scheduler health.
  - **Staff**: Personal dashboard, assigned & personal tasks, completion with required outcome & remarks, personal calendar, reschedule requests, notifications.
- **Automated Reminder Engine**: Server-side 90-minute reminders during `Asia/Kolkata` working hours (Mon–Fri 09:30–18:30, Sat 09:30–17:00, Sun closed), holiday awareness, automatic carry-forward, and downtime catch-up.
- **PWA & Web Push**: Installable on Windows, Android, and iOS Home Screen with Service Worker and VAPID Web Push.
- **₹0/month Hosting**: Built for Cloudflare Pages Free + Supabase Free.

## Quick Start
```bash
npm install
cp .env.example .env
npm run dev
```

## Development Scripts
- `npm run dev` — Start Vite dev server
- `npm run build` — Production build to `dist/`
- `npm run preview` — Preview production build
- `npm run lint` — Run ESLint
- `npm run typecheck` — Run TypeScript compiler check
- `npm run test` — Run Vitest unit & integration tests
- `npm run test:e2e` — Run Playwright end-to-end browser tests

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Supabase Cloud & Cloudflare Pages setup, and [SECURITY.md](./SECURITY.md) for security policies.
