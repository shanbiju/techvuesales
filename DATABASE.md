# TechVue Sales — Database Architecture

All timestamps are stored in **UTC** (`timestamptz`) and calculated/displayed in **Asia/Kolkata**. Primary keys are `uuid` (`gen_random_uuid()`).

## Entity Relationship Overview

```text
auth.users (1) ──── (1) profiles
profiles   (1) ──── (N) task_assignments
tasks      (1) ──── (N) task_assignments
customers  (1) ──── (N) tasks
task_categories (1) ── (N) tasks
task_assignments (1) ─ (1) reminder_queue
task_assignments (1) ─ (N) notification_events
task_assignments (1) ─ (N) reschedule_requests
profiles   (1) ──── (N) notifications
profiles   (1) ──── (N) push_subscriptions
notifications (1) ── (N) push_delivery_jobs
```

## Tables

1. **`profiles`**: `id` (PK, FK `auth.users`), `employee_id` (unique, e.g. `TV001`), `full_name`, `email` (unique), `phone`, `department`, `designation`, `avatar_url`, `role` (`ADMIN` | `STAFF`), `is_active`, `must_change_password`, `created_at`, `updated_at`, `last_login_at`.
2. **`customers`**: `id`, `customer_code` (unique), `name`, `company_name`, `contact_person`, `phone`, `email`, `address`, `notes`, `created_by`, `created_at`, `updated_at`.
3. **`task_categories`**: `id`, `name` (unique), `color`, `is_default`, `is_active`, `sort_order`, `created_at`.
4. **`tasks`**: `id`, `task_code` (unique, e.g. `TSK-0001`), `title`, `category_id`, `customer_id`, `description`, `instructions`, `priority` (`normal` | `high` | `urgent`), `is_personal`, `created_by`, `created_at`, `updated_at`.
5. **`task_assignments`**: `id`, `task_id`, `employee_id`, `assigned_by`, `assigned_at`, `original_due_at`, `due_at`, `status` (`scheduled` | `pending` | `overdue` | `completed` | `cancelled`), `estimated_duration_minutes`, `reminder_interval_minutes` (default 90), `completion_outcome`, `completion_remarks`, `completed_at`, `completed_by`, `cancelled_at`, `updated_at`, `version`.
6. **`reminder_queue`**: `id`, `assignment_id` (unique), `next_reminder_at`, `last_reminder_at`, `reminder_count`, `status` (`active` | `paused` | `completed` | `cancelled`), `lease_expires_at`, `retry_count`, `updated_at`.
7. **`notification_events`**: `id`, `assignment_id`, `employee_id`, `event_type`, `idempotency_key` (unique), `payload`, `created_at`.
8. **`notifications`**: `id`, `employee_id`, `assignment_id`, `event_id`, `type`, `title`, `body`, `is_read`, `read_at`, `created_at`.
9. **`push_subscriptions`**: `id`, `employee_id`, `endpoint` (unique), `p256dh`, `auth`, `user_agent`, `is_active`, `created_at`, `updated_at`.
10. **`push_delivery_jobs`**: `id`, `notification_id`, `subscription_id`, `status` (`pending` | `sent` | `failed` | `dead`), `attempt_count`, `last_error`, `next_attempt_at`, `created_at`, `updated_at`.
11. **`activity_logs`**: `id`, `actor_id`, `action`, `entity_type`, `entity_id`, `metadata`, `created_at`.
12. **`working_hours`**: `day_of_week` (0=Sun..6=Sat, PK), `is_working_day`, `open_time`, `close_time`, `lunch_start`, `lunch_end`, `updated_at`.
13. **`holidays`**: `id`, `holiday_date` (unique), `name`, `is_exceptional_working_day`, `open_time`, `close_time`, `created_by`, `created_at`.
14. **`settings`**: `id` (singleton `1`), `company_name`, `timezone` (`Asia/Kolkata`), `date_format`, `time_format`, `default_reminder_interval_minutes` (90), `routine_reminders_enabled`, `auto_carry_forward`, `require_reschedule_approval`, `require_completion_remarks`, `morning_summary_enabled`, `morning_summary_time`, `closing_summary_enabled`, `closing_summary_time`, `overdue_escalation_enabled`, `generic_push_content`, `updated_at`.
15. **`reschedule_requests`**: `id`, `assignment_id`, `requested_by`, `previous_due_at`, `requested_due_at`, `reason`, `status` (`pending` | `approved` | `rejected`), `reviewed_by`, `review_note`, `reviewed_at`, `created_at`.
16. **`scheduler_health`**: `id` (singleton `1`), `last_run_at`, `last_success_at`, `jobs_claimed`, `jobs_processed`, `jobs_failed`, `last_error`, `updated_at`.

## Indexes
- `task_assignments(employee_id, status, due_at)`
- `task_assignments(task_id)`
- `reminder_queue(status, next_reminder_at)`
- `notifications(employee_id, is_read, created_at DESC)`
- `activity_logs(entity_type, entity_id, created_at DESC)`
- `push_delivery_jobs(status, next_attempt_at)`
