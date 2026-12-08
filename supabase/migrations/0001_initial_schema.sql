-- TechVue Sales — 0001_initial_schema.sql
-- Normalized PostgreSQL schema with UUID PKs, UTC timestamps, constraints, and indexes.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Sequences for human-readable codes
CREATE SEQUENCE IF NOT EXISTS public.employee_id_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.customer_code_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.task_code_seq START WITH 1 INCREMENT BY 1;

-- 1. profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_id text NOT NULL UNIQUE DEFAULT ('TV' || lpad(nextval('public.employee_id_seq')::text, 3, '0')),
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email text NOT NULL UNIQUE,
  phone text,
  department text NOT NULL DEFAULT 'Sales',
  designation text NOT NULL DEFAULT 'Sales Executive',
  avatar_url text,
  role text NOT NULL DEFAULT 'STAFF' CHECK (role IN ('ADMIN', 'STAFF')),
  is_active boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

-- 2. customers (lightweight directory)
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code text NOT NULL UNIQUE DEFAULT ('CUST-' || lpad(nextval('public.customer_code_seq')::text, 4, '0')),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  company_name text,
  contact_person text,
  phone text NOT NULL,
  email text,
  address text,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. task_categories
CREATE TABLE IF NOT EXISTS public.task_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  color text NOT NULL DEFAULT '#009A3E',
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. tasks (master task definition)
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_code text NOT NULL UNIQUE DEFAULT ('TSK-' || lpad(nextval('public.task_code_seq')::text, 4, '0')),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  category_id uuid NOT NULL REFERENCES public.task_categories(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name_snapshot text,
  customer_phone_snapshot text,
  customer_email_snapshot text,
  customer_location_snapshot text,
  description text,
  instructions text,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high', 'urgent')),
  is_personal boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. task_assignments (independent per-employee assignment lifecycle)
CREATE TABLE IF NOT EXISTS public.task_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  original_due_at timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'pending', 'overdue', 'completed', 'cancelled')),
  estimated_duration_minutes integer CHECK (estimated_duration_minutes IS NULL OR estimated_duration_minutes > 0),
  reminder_interval_minutes integer NOT NULL DEFAULT 90 CHECK (reminder_interval_minutes >= 15 AND reminder_interval_minutes <= 1440),
  completion_outcome text,
  completion_remarks text,
  completed_at timestamptz,
  completed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  cancelled_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1,
  UNIQUE (task_id, employee_id)
);

-- 6. reminder_queue (persistent reminder scheduling with lease & retry support)
CREATE TABLE IF NOT EXISTS public.reminder_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL UNIQUE REFERENCES public.task_assignments(id) ON DELETE CASCADE,
  next_reminder_at timestamptz NOT NULL,
  last_reminder_at timestamptz,
  reminder_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'cancelled')),
  lease_expires_at timestamptz,
  retry_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. notification_events (idempotency & audit trail for logical events)
CREATE TABLE IF NOT EXISTS public.notification_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid REFERENCES public.task_assignments(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN (
    'task_assigned', 'task_due', 'task_pending', 'task_overdue',
    'task_completed', 'task_cancelled', 'task_rescheduled',
    'reschedule_requested', 'reschedule_reviewed', 'follow_up_required',
    'announcement', 'morning_summary', 'closing_summary'
  )),
  idempotency_key text NOT NULL UNIQUE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. notifications (in-app notification centre)
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assignment_id uuid REFERENCES public.task_assignments(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.notification_events(id) ON DELETE SET NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  deep_link text NOT NULL DEFAULT '/notifications',
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. push_subscriptions (Web Push endpoints per device)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 10. push_delivery_jobs (persistent Web Push outbox with bounded retries)
CREATE TABLE IF NOT EXISTS public.push_delivery_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.push_subscriptions(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'dead')),
  attempt_count integer NOT NULL DEFAULT 0,
  last_error text,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 11. activity_logs (immutable operational & administrative audit log)
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. working_hours (0=Sunday .. 6=Saturday)
CREATE TABLE IF NOT EXISTS public.working_hours (
  day_of_week integer PRIMARY KEY CHECK (day_of_week BETWEEN 0 AND 6),
  is_working_day boolean NOT NULL DEFAULT true,
  open_time time NOT NULL DEFAULT '09:30:00',
  close_time time NOT NULL DEFAULT '18:30:00',
  lunch_start time,
  lunch_end time,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 13. holidays (closed holidays or exceptional working days)
CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date date NOT NULL UNIQUE,
  name text NOT NULL,
  is_exceptional_working_day boolean NOT NULL DEFAULT false,
  open_time time,
  close_time time,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. settings (singleton company configuration)
CREATE TABLE IF NOT EXISTS public.settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name text NOT NULL DEFAULT 'TechVue',
  app_name text NOT NULL DEFAULT 'TechVue Sales',
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  date_format text NOT NULL DEFAULT 'DD/MM/YYYY',
  time_format text NOT NULL DEFAULT '12h' CHECK (time_format IN ('12h', '24h')),
  default_reminder_interval_minutes integer NOT NULL DEFAULT 90 CHECK (default_reminder_interval_minutes >= 15),
  routine_reminders_enabled boolean NOT NULL DEFAULT true,
  auto_carry_forward boolean NOT NULL DEFAULT true,
  require_reschedule_approval boolean NOT NULL DEFAULT true,
  require_completion_remarks boolean NOT NULL DEFAULT true,
  allow_staff_rescheduling boolean NOT NULL DEFAULT true,
  morning_summary_enabled boolean NOT NULL DEFAULT false,
  morning_summary_time time NOT NULL DEFAULT '09:30:00',
  closing_summary_enabled boolean NOT NULL DEFAULT false,
  closing_summary_time time NOT NULL DEFAULT '18:15:00',
  overdue_escalation_enabled boolean NOT NULL DEFAULT false,
  generic_push_content boolean NOT NULL DEFAULT false,
  log_retention_days integer NOT NULL DEFAULT 90,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 15. reschedule_requests
CREATE TABLE IF NOT EXISTS public.reschedule_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.task_assignments(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  previous_due_at timestamptz NOT NULL,
  requested_due_at timestamptz NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 3),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 16. scheduler_health (singleton health monitor)
CREATE TABLE IF NOT EXISTS public.scheduler_health (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_run_at timestamptz,
  last_success_at timestamptz,
  jobs_claimed integer NOT NULL DEFAULT 0,
  jobs_processed integer NOT NULL DEFAULT 0,
  jobs_failed integer NOT NULL DEFAULT 0,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for query & scheduler performance
CREATE INDEX IF NOT EXISTS idx_profiles_role_active ON public.profiles(role, is_active);
CREATE INDEX IF NOT EXISTS idx_tasks_created_by ON public.tasks(created_by);
CREATE INDEX IF NOT EXISTS idx_tasks_customer_id ON public.tasks(customer_id);
CREATE INDEX IF NOT EXISTS idx_assignments_emp_status_due ON public.task_assignments(employee_id, status, due_at);
CREATE INDEX IF NOT EXISTS idx_assignments_task_id ON public.task_assignments(task_id);
CREATE INDEX IF NOT EXISTS idx_reminder_queue_due ON public.reminder_queue(status, next_reminder_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_notifications_emp_unread ON public.notifications(employee_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_jobs_pending ON public.push_delivery_jobs(status, next_attempt_at) WHERE status IN ('pending', 'failed');
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity ON public.activity_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reschedule_requests_status ON public.reschedule_requests(status, created_at DESC);

-- Updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_assignments_updated_at ON public.task_assignments;
CREATE TRIGGER trg_assignments_updated_at BEFORE UPDATE ON public.task_assignments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reminder_queue_updated_at ON public.reminder_queue;
CREATE TRIGGER trg_reminder_queue_updated_at BEFORE UPDATE ON public.reminder_queue FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_push_subs_updated_at ON public.push_subscriptions;
CREATE TRIGGER trg_push_subs_updated_at BEFORE UPDATE ON public.push_subscriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_push_jobs_updated_at ON public.push_delivery_jobs;
CREATE TRIGGER trg_push_jobs_updated_at BEFORE UPDATE ON public.push_delivery_jobs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
