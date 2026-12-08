# TechVue Sales — Security Architecture & Threat Model

## 1. Security Controls
- **Authentication**: Supabase Auth (email/password) with public signup disabled (`enable_signup = false`). Sessions persist across restarts via official Supabase token storage and automatic refresh.
- **Role Enforcement**: Roles (`ADMIN`, `STAFF`) live in `public.profiles.role`, never in `user_metadata`. All RLS policies and `SECURITY DEFINER` RPCs verify `auth.uid()`, `profiles.is_active = true`, and `profiles.role`.
- **Mandatory Password Change**: `profiles.must_change_password` blocks normal app routes and sensitive RPCs until the employee updates their temporary password.
- **Row Level Security (RLS)**: Enabled on all 16 business tables with deny-by-default.
  - Staff can only read/update their own `task_assignments` (via controlled RPCs), read their own `notifications`, manage their own `push_subscriptions`, and read `customers` linked to their assignments.
  - Staff cannot modify `role`, `is_active`, `reminder_queue`, `activity_logs`, or `settings`.
- **SECURITY DEFINER Hygiene**: Fixed `SET search_path = public, pg_temp`, fully qualified object names, explicit caller authorization checks, no dynamic SQL.
- **Secret Management**:
  - Frontend `.env` only receives `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`.
  - `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, and `CRON_SECRET` reside strictly in Supabase Edge Function secrets.
- **XSS & Injection**: React auto-escaping, Zod input validation, formula-injection sanitization (`=`, `+`, `-`, `@`, `\t`, `\r` prefix escaping) on all CSV/XLSX exports, CSP & security headers in `public/_headers` for Cloudflare Pages.
- **Service Worker Safety**: Static assets only; never caches auth tokens or confidential API responses.
