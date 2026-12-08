# TechVue Sales — Implementation Plan

## 1. Project Overview
**TechVue Sales** is an internal sales employee management, activity planning, task assignment, calendar, and automated reminder web application for **TechVue**, designed for **₹0/month** initial recurring hosting cost using **React + TypeScript + Vite + Tailwind CSS** on **Cloudflare Pages** and **Supabase Cloud** (PostgreSQL, Auth, RLS, Edge Functions, Cron, Realtime).

## 2. Workspace Inspection Findings
- Target project directory: `f:\Vscc\Techvuesales` (initially empty).
- Official TechVue logo assets located at:
  - `F:\Vscc\techvuebilling\assets\techvue-logo.png`
  - `F:\Vscc\techvuebilling\assets\techvue-logo.ico`
- Brand palette extracted directly from the original TechVue logo:
  - Primary Midnight Navy: `#040A2B` (wordmark "TECH" / "Vue" & trunk)
  - Accent Cobalt Blue: `#0047B3` (left root node)
  - Primary Emerald Green: `#009A3E` (canopy mid-tone)
  - Deep Forest Green: `#0B5E28` (canopy dark-tone)
  - Fresh Lime Green: `#84C318` (canopy highlight)
  - Clean Surface / Canvas: `#F8FAFC` / `#FFFFFF`

## 3. Architecture & Technical Decisions
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, TanStack Query v5, React Hook Form + Zod, Lucide React, ExcelJS (for safe XLSX export with formula-injection neutralization), custom responsive Calendar (Daily/Weekly/Monthly/Agenda) without paid plugins.
- **Backend**: Supabase PostgreSQL with normalized schema, UUID PKs, strict RLS (deny-by-default), `SECURITY DEFINER` RPCs with fixed `search_path`, and Deno Edge Functions for privileged Auth Admin operations (`create-employee`, `reset-employee-password`, `manage-employee-status`) and background scheduling (`process-reminders`, `dispatch-push`, `test-notification`).
- **Reminder Engine**: Server-side PostgreSQL `reminder_queue` + `claim_reminder_jobs` + Supabase Cron + `process-reminders` Edge Function.
  - Default interval: 90 minutes.
  - Timezone: `Asia/Kolkata` (UTC stored in DB).
  - Working hours: Mon–Fri 09:30–18:30, Sat 09:30–17:00, Sun closed; holidays & exceptional working days supported.
  - Automatic carry-forward to next working opening without mutating `original_due_at`.
  - Consolidated catch-up after downtime (at most 1 catch-up per eligible unfinished assignment).
- **Notifications**: In-app Notification Centre + Web Push (VAPID + Service Worker) with generic lock-screen option and bounded retries.
- **PWA**: `manifest.webmanifest`, original TechVue icons (standard + maskable), Service Worker (`sw.js`) caching static assets only (never auth tokens or confidential API data), offline banner.
- **Local Development / Demo Mode**: Since Supabase Cloud credentials may not be configured in `.env` during initial offline/local development, the app validates `.env` at startup and provides a clearly labeled **Local Preview / Demo Mode** (persisted in `localStorage`) for UI/UX & workflow verification while keeping real Supabase Auth/DB integration as the primary production path.

## 4. Phased Delivery Plan
1. **Phase 1 — Planning & Architecture**: Inspect workspace, extract logo/palette, write `PLAN.md`, `AGENTS.md`, `PROGRESS.md`, `ARCHITECTURE.md`, `SECURITY.md`, `DATABASE.md`, `README.md`, `DEPLOYMENT.md`, `TEST_REPORT.md`.
2. **Phase 2 — Toolchain & Frontend Foundation**: Initialize Vite + React + TypeScript + Tailwind + Vitest + Playwright, copy original TechVue logo assets, build design tokens, responsive Admin/Staff shells, Login page, Offline indicator.
3. **Phase 3 — Supabase Foundation**: Author SQL migrations (`0001_initial_schema.sql`, `0002_rls_policies.sql`, `0003_rpc_functions.sql`, `0004_seed_defaults.sql`), TypeScript DB types, Edge Functions, and `supabase/config.toml`.
4. **Phase 4 — Authentication & Role Guards**: Unified login, persistent session, first-admin setup script, mandatory first-login password change, disabled account enforcement.
5. **Phase 5 — Employee Management**: Admin employee CRUD, auto-generated `TV001` IDs, password reset, disable/reactivate, activity/performance views.
6. **Phase 6 — Task Management**: Master tasks + independent `task_assignments`, 1/many/all-staff assignment, personal tasks, completion with required outcome & remarks, rescheduling & approval workflow, cancellation, reopening, activity logs.
7. **Phase 7 — Calendar Planner**: Daily, Weekly, Monthly, Agenda views; employee/category/status/priority filters; holiday & closed-day indicators; conflict warnings; direct task creation.
8. **Phase 8 — Reminder Engine**: Centralized `workingHours.ts` & SQL working-hours functions, `reminder_queue`, `claim_reminder_jobs`, `process-reminders`, 90-min cycle, carry-forward, downtime catch-up, simulated-clock unit & integration tests.
9. **Phase 9 — Notifications & Web Push**: Notification centre, unread badge, mark read, preferences, Service Worker push handler, VAPID subscription registration, test notification.
10. **Phase 10 — Customers, Reports, Exports & Settings**: Customer directory, Admin & Staff reports, formula-safe XLSX & CSV export, Company settings, working hours, holidays, scheduler health, global search.
11. **Phase 11 — PWA & Responsive Refinement**: Manifest, icons, iOS install guide, 360px–1920px responsive audit.
12. **Phase 12 — Testing & Deployment**: Unit tests, SQL policy tests, Playwright E2E & browser visual inspection across viewports, production build, documentation updates.

## 5. Free-Tier Limitations & Risks
- **Supabase Free**: 500 MB database, 5 GB egress, 50,000 MAUs, 500K Edge Function invocations/month, project pauses after 7 days of inactivity.
- **Cloudflare Pages Free**: Unlimited bandwidth, 500 builds/month, 100 custom domains.
- **Web Push**: Best-effort delivery; iOS requires iOS 16.4+ installed to Home Screen.
