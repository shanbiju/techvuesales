# TechVue Sales — Agent Coordination & Conventions

## Roles & Responsibilities
- **Architect / Coordinator**: Owns `PLAN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `PROGRESS.md`, shared types, and phase verification.
- **Database & Backend Engineer**: Owns `supabase/migrations/`, `supabase/functions/`, `supabase/tests/`, and `src/types/database.ts`.
- **Frontend & UI/UX Engineer**: Owns `src/styles/`, `src/components/`, `src/layouts/`, `src/pages/`, `src/features/`, and PWA assets (`public/manifest.webmanifest`, `public/sw.js`).
- **QA & Security Engineer**: Owns `tests/unit/`, `tests/integration/`, `tests/e2e/`, browser responsive verification, and `TEST_REPORT.md`.

## Shared Contracts
- Timezone: `Asia/Kolkata` for all business-hour calculations; UTC (`timestamptz`) in storage.
- Working-hours rules are centralized in `src/utils/workingHours.ts` and mirrored in PostgreSQL functions `is_working_time` / `next_working_opening`.
- All task lifecycle mutations go through RPCs (`create_task_with_assignments`, `complete_assignment`, `reschedule_assignment`, `cancel_assignment`, `reopen_assignment`, `reassign_assignment`, `request_reschedule`, `review_reschedule_request`) or their local-demo equivalents when running without Supabase credentials.
