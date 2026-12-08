# TechVue Sales — Test Report

## 1. Automated Static Checks & Build
- **TypeScript (`npm run typecheck` / `tsc --noEmit`)**: Passed (0 errors).
- **ESLint (`npm run lint`)**: Passed (0 errors, 2 fast-refresh warnings).
- **Production Build (`npm run build` / `tsc -b && vite build`)**: Passed in 4.60s (`dist/` generated with code-split chunks).

## 2. Unit & Integration Tests (`npm run test` / Vitest)
- **Result**: **3 test files passed, 9 tests passed** (0 failures).
  - `tests/unit/workingHours.test.ts` (7 tests):
    - Weekday 09:30–18:30 IST inclusive bounds & outside-hours rejection.
    - Saturday 09:30–17:00 IST inclusive bounds & Sunday closed.
    - Exact 90-minute weekday reminder sequence (09:30 → 18:30) and carry-forward to next day 09:30.
    - Saturday 17:00 carry-forward over closed Sunday to Monday 09:30, and skipping Monday holiday to Tuesday 09:30.
    - 16:30 weekday task: 16:30 → 18:00 → next working day 09:30.
    - Future scheduled tasks never marked overdue.
    - Pre-opening schedule clamped to 09:30 opening.
  - `tests/unit/export.test.ts` (1 test):
    - Formula-injection neutralization for `=`, `+`, `-`, `@`, `\t`, `\r`.
  - `tests/integration/acceptanceWorkflow.test.ts` (1 test):
    - Admin employee creation (`TV004`), forced password change, multi-employee task assignment, independent completion with remarks, and reminder stopping for completed employee while unfinished employee remains active.

## 3. Browser E2E & Responsive Audit (`npm run test:e2e` / Playwright Chromium)
- **Result**: **7 passed** in 18.6s (0 failures, 0 console errors).
  - Verified zero horizontal overflow (`scrollWidth <= innerWidth`) and clean rendering on Login & Dashboard at:
    - `360x800` (Mobile)
    - `390x844` (Mobile)
    - `768x1024` (Tablet)
    - `1024x768` (Laptop)
    - `1440x900` (Desktop)
    - `1920x1080` (Wide Desktop)
  - Verified full Admin + Staff E2E workflow: Admin sign-in, employee creation, Calendar/Reports/Settings navigation, Staff sign-in, persistent login across page reload, and task completion with remarks.

## 4. Tests Requiring Live Supabase Cloud / Real Devices
- Live Supabase RLS policy enforcement, `pg_cron` 1-minute invocation of `process-reminders`, and real VAPID Web Push delivery on physical Android/iOS Home Screen PWAs require configuring `.env` with live Supabase Cloud credentials, deploying Edge Functions, and setting `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `CRON_SECRET`.
