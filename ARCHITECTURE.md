# TechVue Sales — System Architecture

## 1. High-Level Architecture

```text
+-------------------------------------------------------------------+
|                   Cloudflare Pages (HTTPS, Free)                  |
|   React 19 + TypeScript + Vite + Tailwind CSS + PWA ServiceWorker |
+---------------------------------+---------------------------------+
                                  |
             HTTPS / WSS (Supabase JS v2 + Publishable Key)
                                  |
+---------------------------------v---------------------------------+
|                     Supabase Cloud (Free Tier)                    |
|                                                                   |
|  +---------------+   +------------------+   +------------------+  |
|  | Supabase Auth |   | PostgreSQL + RLS |   | Realtime (Scoped)|  |
|  | (Persistent)  |   | + RPC Functions  |   |                  |  |
|  +---------------+   +--------+---------+   +------------------+  |
|                               |                                   |
|  +----------------------------v--------------------------------+  |
|  |          Deno Edge Functions & Supabase Cron                |  |
|  |  - create-employee            - process-reminders (1 min)   |  |
|  |  - reset-employee-password    - dispatch-push               |  |
|  |  - manage-employee-status     - test-notification           |  |
|  +-------------------------------------------------------------+  |
+-------------------------------------------------------------------+
                                  |
                       Web Push (VAPID / HTTPS)
                                  |
+---------------------------------v---------------------------------+
|            Desktop & Mobile Browsers / Installed PWAs             |
+-------------------------------------------------------------------+
```

## 2. Frontend Architecture
- **Routing (`src/App.tsx`)**: React Router with lazy-loaded pages, `ProtectedRoute` (checks authenticated session, active status, and `must_change_password`), and `AdminRoute` (checks `role === 'ADMIN'`).
- **State & Caching**:
  - `AuthContext`: Manages Supabase Auth session persistence (`persistSession: true`, `autoRefreshToken: true`), profile loading, and local demo fallback when Supabase env vars are unconfigured.
  - `TanStack Query`: Caches queries, invalidates on mutations, refetches on window focus/reconnect.
  - `Realtime`: Scoped subscriptions to `task_assignments` and `notifications` filtered by `employee_id` (or all for Admin).
- **Centralized Scheduling Logic (`src/utils/workingHours.ts`)**:
  - Single source of truth on the frontend matching PostgreSQL `is_working_time` and `next_working_opening` functions in `Asia/Kolkata`.
- **UI & Design System (`src/styles/tokens.css`, `src/components/ui/`)**:
  - Extracted from the TechVue logo: Midnight Navy (`#040A2B`), Cobalt Blue (`#0047B3`), Emerald Green (`#009A3E`), Forest Green (`#0B5E28`), Lime Green (`#84C318`).
  - Independent mobile layout (bottom navigation bar + one-handed quick-action FAB) vs. desktop layout (collapsible left sidebar + top search/notification header).

## 3. Backend & Reminder Engine Architecture
- **Master Task vs. Assignment Split**:
  - `tasks` holds shared metadata (title, category, customer, description, instructions, priority).
  - `task_assignments` holds per-employee lifecycle (`employee_id`, `original_due_at`, `due_at`, `status`, `completion_outcome`, `completion_remarks`, `completed_at`, `version`).
  - Completing an assignment for Employee A only updates Employee A's row and cancels Employee A's `reminder_queue` row; Employee B & C continue independently.
- **Transactional Outbox & Job Claiming**:
  1. Supabase Cron triggers `process-reminders` every minute (or checks `reminder_queue` in SQL first).
  2. `claim_reminder_jobs(batch_size, lease_seconds)` atomically locks eligible `reminder_queue` rows using `FOR UPDATE SKIP LOCKED`, sets `lease_expires_at`, and verifies `profiles.is_active = true` and `task_assignments.status IN ('scheduled', 'pending', 'overdue')`.
  3. Outside the DB transaction, `process-reminders` evaluates working hours (`Asia/Kolkata`), holidays, and carry-forward rules:
     - If outside working hours, advances `next_reminder_at` to next working opening without generating a notification.
     - If inside working hours and due, inserts into `notification_events` (with idempotency key `(assignment_id, cycle_index)`), creates `notifications` row, enqueues `push_delivery_jobs`, and advances `next_reminder_at` by `reminder_interval_minutes` (default 90), clamped/carried forward to working hours.
     - If recovering from downtime (multiple intervals missed), emits at most ONE consolidated catch-up reminder and resets next slot forward.
  4. `dispatch-push` sends Web Push payloads with VAPID authentication and cleans up `410 Gone` / `404` invalid subscriptions.
