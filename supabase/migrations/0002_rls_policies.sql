-- TechVue Sales — 0002_rls_policies.sql
-- Deny-by-default Row Level Security with non-recursive SECURITY DEFINER helpers.

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT p.role = 'ADMIN' AND p.is_active FROM public.profiles p WHERE p.id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.user_must_change_password()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT p.must_change_password FROM public.profiles p WHERE p.id = auth.uid()),
    true
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.user_must_change_password() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_must_change_password() TO authenticated;

-- Enable RLS on all business tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_delivery_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reschedule_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduler_health ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

-- Staff may only update safe personal fields (phone, avatar_url) when active
-- Role, is_active, employee_id, email, must_change_password are protected via trigger/RPC.
CREATE POLICY profiles_update_own_safe ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() AND public.is_active_user())
  WITH CHECK (id = auth.uid() AND public.is_active_user());

-- Protect sensitive columns from direct client UPDATE by non-admins
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
      OR NEW.is_active IS DISTINCT FROM OLD.is_active
      OR NEW.employee_id IS DISTINCT FROM OLD.employee_id
      OR NEW.email IS DISTINCT FROM OLD.email
      OR NEW.department IS DISTINCT FROM OLD.department
      OR NEW.designation IS DISTINCT FROM OLD.designation THEN
      RAISE EXCEPTION 'Unauthorized modification of protected profile fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_update ON public.profiles;
CREATE TRIGGER trg_guard_profile_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_update();

-- CUSTOMERS
CREATE POLICY customers_select_authorized ON public.customers
  FOR SELECT TO authenticated
  USING (
    public.is_active_user() AND NOT public.user_must_change_password() AND (
      public.is_admin()
      OR created_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.tasks t
        JOIN public.task_assignments ta ON ta.task_id = t.id
        WHERE t.customer_id = customers.id AND ta.employee_id = auth.uid()
      )
    )
  );

CREATE POLICY customers_insert_authorized ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user() AND NOT public.user_must_change_password() AND (public.is_admin() OR created_by = auth.uid()));

CREATE POLICY customers_update_admin ON public.customers
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- TASK_CATEGORIES
CREATE POLICY categories_select_active ON public.task_categories
  FOR SELECT TO authenticated
  USING (public.is_active_user());

CREATE POLICY categories_manage_admin ON public.task_categories
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- TASKS
CREATE POLICY tasks_select_assigned_or_admin ON public.tasks
  FOR SELECT TO authenticated
  USING (
    public.is_active_user() AND NOT public.user_must_change_password() AND (
      public.is_admin()
      OR created_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.task_assignments ta
        WHERE ta.task_id = tasks.id AND ta.employee_id = auth.uid()
      )
    )
  );

-- TASK_ASSIGNMENTS
CREATE POLICY assignments_select_own_or_admin ON public.task_assignments
  FOR SELECT TO authenticated
  USING (
    public.is_active_user() AND NOT public.user_must_change_password() AND (
      public.is_admin() OR employee_id = auth.uid()
    )
  );

-- NOTIFICATIONS
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (public.is_active_user() AND (employee_id = auth.uid() OR public.is_admin()));

CREATE POLICY notifications_update_own_read ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.is_active_user() AND employee_id = auth.uid())
  WITH CHECK (public.is_active_user() AND employee_id = auth.uid());

-- PUSH_SUBSCRIPTIONS
CREATE POLICY push_subs_manage_own ON public.push_subscriptions
  FOR ALL TO authenticated
  USING (public.is_active_user() AND employee_id = auth.uid())
  WITH CHECK (public.is_active_user() AND employee_id = auth.uid());

-- WORKING_HOURS, HOLIDAYS, SETTINGS (Readable by active users, writable only by Admin)
CREATE POLICY working_hours_select_active ON public.working_hours
  FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY working_hours_manage_admin ON public.working_hours
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY holidays_select_active ON public.holidays
  FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY holidays_manage_admin ON public.holidays
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY settings_select_active ON public.settings
  FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY settings_manage_admin ON public.settings
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- RESCHEDULE_REQUESTS
CREATE POLICY reschedule_select_own_or_admin ON public.reschedule_requests
  FOR SELECT TO authenticated
  USING (public.is_active_user() AND (requested_by = auth.uid() OR public.is_admin()));

-- ACTIVITY_LOGS & SCHEDULER_HEALTH (Admin read-only)
CREATE POLICY activity_logs_select_admin ON public.activity_logs
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY scheduler_health_select_admin ON public.scheduler_health
  FOR SELECT TO authenticated USING (public.is_admin());

-- reminder_queue, notification_events, push_delivery_jobs have NO direct client policies (deny all; accessed only by SECURITY DEFINER RPCs & service_role).
