-- TechVue Sales: Row Level Security, Working Hours & Transactional RPCs

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'ADMIN'
  );
$$;

-- Enable RLS on all tables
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
ALTER TABLE public.reschedule_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduler_health ENABLE ROW LEVEL SECURITY;

-- Profiles policies (prevent staff from escalating role/status)
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT
  USING (public.is_active_admin() OR id = auth.uid());
CREATE POLICY "profiles_admin_all" ON public.profiles FOR ALL
  USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());
CREATE POLICY "profiles_self_update" ON public.profiles FOR UPDATE
  USING (id = auth.uid() AND public.is_active_user())
  WITH CHECK (
    id = auth.uid() AND public.is_active_user()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid())
    AND employee_id = (SELECT p.employee_id FROM public.profiles p WHERE p.id = auth.uid())
  );

-- Customers: Admin all; Staff can read customers linked to their assignments or created by them
CREATE POLICY "customers_admin" ON public.customers FOR ALL
  USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());
CREATE POLICY "customers_staff_select" ON public.customers FOR SELECT
  USING (public.is_active_user() AND (
    created_by = auth.uid() OR EXISTS (
      SELECT 1 FROM public.task_assignments ta
      JOIN public.tasks t ON t.id = ta.task_id
      WHERE ta.employee_id = auth.uid() AND t.customer_id = customers.id
    )
  ));
CREATE POLICY "customers_staff_insert" ON public.customers FOR INSERT
  WITH CHECK (public.is_active_user() AND created_by = auth.uid());

-- Categories, Working Hours, Holidays, Settings: readable by active users, writable by Admin
CREATE POLICY "cat_read" ON public.task_categories FOR SELECT USING (public.is_active_user());
CREATE POLICY "cat_admin" ON public.task_categories FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

CREATE POLICY "wh_read" ON public.working_hours FOR SELECT USING (public.is_active_user());
CREATE POLICY "wh_admin" ON public.working_hours FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

CREATE POLICY "hol_read" ON public.holidays FOR SELECT USING (public.is_active_user());
CREATE POLICY "hol_admin" ON public.holidays FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

CREATE POLICY "set_read" ON public.settings FOR SELECT USING (public.is_active_user());
CREATE POLICY "set_admin" ON public.settings FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

CREATE POLICY "sched_health_admin" ON public.scheduler_health FOR SELECT USING (public.is_active_admin());
CREATE POLICY "activity_admin" ON public.activity_logs FOR SELECT USING (public.is_active_admin());

-- Tasks & Assignments
CREATE POLICY "tasks_admin" ON public.tasks FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());
CREATE POLICY "tasks_staff_select" ON public.tasks FOR SELECT
  USING (public.is_active_user() AND (
    created_by = auth.uid() OR EXISTS (
      SELECT 1 FROM public.task_assignments ta WHERE ta.task_id = tasks.id AND ta.employee_id = auth.uid()
    )
  ));

CREATE POLICY "assignments_admin" ON public.task_assignments FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());
CREATE POLICY "assignments_staff_select" ON public.task_assignments FOR SELECT
  USING (public.is_active_user() AND employee_id = auth.uid());

-- Notifications & Push Subscriptions
CREATE POLICY "notif_select" ON public.notifications FOR SELECT
  USING (public.is_active_admin() OR (public.is_active_user() AND employee_id = auth.uid()));
CREATE POLICY "notif_update_self" ON public.notifications FOR UPDATE
  USING (public.is_active_user() AND employee_id = auth.uid())
  WITH CHECK (employee_id = auth.uid());

CREATE POLICY "push_sub_self" ON public.push_subscriptions FOR ALL
  USING (public.is_active_user() AND employee_id = auth.uid())
  WITH CHECK (public.is_active_user() AND employee_id = auth.uid());

CREATE POLICY "resched_admin" ON public.reschedule_requests FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());
CREATE POLICY "resched_staff_select" ON public.reschedule_requests FOR SELECT
  USING (public.is_active_user() AND requested_by = auth.uid());

-- Centralized Working-Hours Reminder Calculator (Asia/Kolkata)
CREATE OR REPLACE FUNCTION public.next_working_reminder_at(
  p_candidate TIMESTAMPTZ,
  p_interval_minutes INTEGER DEFAULT 90
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_local TIMESTAMP := (p_candidate AT TIME ZONE 'Asia/Kolkata');
  v_date DATE;
  v_time TIME;
  v_dow SMALLINT;
  v_is_working BOOLEAN;
  v_open TIME;
  v_close TIME;
  v_hol RECORD;
  v_iter INTEGER := 0;
BEGIN
  WHILE v_iter < 30 LOOP
    v_iter := v_iter + 1;
    v_date := v_local::DATE;
    v_time := v_local::TIME;
    v_dow := EXTRACT(DOW FROM v_local)::SMALLINT;

    SELECT * INTO v_hol FROM public.holidays WHERE holiday_date = v_date;
    IF FOUND THEN
      v_is_working := v_hol.is_working_override;
      v_open := COALESCE(v_hol.open_time, TIME '09:30');
      v_close := COALESCE(v_hol.close_time, TIME '18:30');
    ELSE
      SELECT is_working_day, open_time, close_time
      INTO v_is_working, v_open, v_close
      FROM public.working_hours WHERE day_of_week = v_dow;
      IF NOT FOUND THEN
        v_is_working := (v_dow <> 0);
        v_open := TIME '09:30';
        v_close := CASE WHEN v_dow = 6 THEN TIME '17:00' ELSE TIME '18:30' END;
      END IF;
    END IF;

    IF v_is_working THEN
      IF v_time < v_open THEN
        RETURN (v_date + v_open) AT TIME ZONE 'Asia/Kolkata';
      ELSIF v_time <= v_close THEN
        RETURN (v_date + v_time) AT TIME ZONE 'Asia/Kolkata';
      END IF;
    END IF;

    v_local := ((v_date + 1) + TIME '00:00');
  END LOOP;
  RETURN p_candidate;
END;
$$;

-- Transactional RPC: Create Task with Independent Assignments + Initial Reminder Queue + Notifications
CREATE OR REPLACE FUNCTION public.create_task_with_assignments(
  p_title TEXT,
  p_category_id UUID,
  p_customer_id UUID,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_customer_email TEXT,
  p_customer_location TEXT,
  p_description TEXT,
  p_instructions TEXT,
  p_priority public.task_priority,
  p_due_at TIMESTAMPTZ,
  p_employee_ids UUID[],
  p_estimated_duration_minutes INTEGER DEFAULT NULL,
  p_reminder_interval_minutes INTEGER DEFAULT 90
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_is_admin BOOLEAN := public.is_active_admin();
  v_is_personal BOOLEAN := false;
  v_task_id UUID;
  v_emp UUID;
  v_assign_id UUID;
  v_first_rem TIMESTAMPTZ;
  v_target_emps UUID[];
BEGIN
  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized or disabled account';
  END IF;

  IF v_is_admin THEN
    v_target_emps := p_employee_ids;
    IF v_target_emps IS NULL OR array_length(v_target_emps, 1) IS NULL THEN
      RAISE EXCEPTION 'At least one employee must be assigned';
    END IF;
  ELSE
    v_target_emps := ARRAY[v_caller];
    v_is_personal := true;
  END IF;

  INSERT INTO public.tasks (
    title, category_id, customer_id, customer_name, customer_phone,
    customer_email, customer_location, description, instructions,
    priority, is_personal, created_by
  ) VALUES (
    p_title, p_category_id, p_customer_id, COALESCE(p_customer_name, ''),
    COALESCE(p_customer_phone, ''), COALESCE(p_customer_email, ''),
    COALESCE(p_customer_location, ''), COALESCE(p_description, ''),
    COALESCE(p_instructions, ''), p_priority, v_is_personal, v_caller
  ) RETURNING id INTO v_task_id;

  v_first_rem := public.next_working_reminder_at(p_due_at, p_reminder_interval_minutes);

  FOREACH v_emp IN ARRAY v_target_emps LOOP
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_emp AND is_active = true) THEN
      CONTINUE;
    END IF;

    INSERT INTO public.task_assignments (
      task_id, employee_id, assigned_by, original_due_at, due_at,
      status, estimated_duration_minutes, reminder_interval_minutes
    ) VALUES (
      v_task_id, v_emp, v_caller, p_due_at, p_due_at,
      CASE WHEN p_due_at > now() THEN 'SCHEDULED'::public.assignment_status ELSE 'PENDING'::public.assignment_status END,
      p_estimated_duration_minutes, p_reminder_interval_minutes
    ) RETURNING id INTO v_assign_id;

    INSERT INTO public.reminder_queue (assignment_id, next_reminder_at, status)
    VALUES (v_assign_id, v_first_rem, 'ACTIVE');

    INSERT INTO public.notifications (employee_id, assignment_id, type, title, body)
    VALUES (v_emp, v_assign_id, 'TASK_ASSIGNED', 'New Task: ' || p_title,
            'Scheduled for ' || to_char(p_due_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon HH12:MI AM'));

    INSERT INTO public.activity_logs (actor_id, assignment_id, action, details)
    VALUES (v_caller, v_assign_id, 'ASSIGNMENT_CREATED', jsonb_build_object('task_id', v_task_id, 'employee_id', v_emp));
  END LOOP;

  RETURN v_task_id;
END;
$$;

-- Transactional RPC: Complete Assignment (independent per employee, stops reminders)
CREATE OR REPLACE FUNCTION public.complete_assignment(
  p_assignment_id UUID,
  p_outcome TEXT,
  p_remarks TEXT
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_rec RECORD;
  v_adm RECORD;
BEGIN
  IF NOT public.is_active_user() THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF trim(COALESCE(p_remarks, '')) = '' THEN RAISE EXCEPTION 'Completion remarks are required'; END IF;

  SELECT ta.*, t.title INTO v_rec
  FROM public.task_assignments ta
  JOIN public.tasks t ON t.id = ta.task_id
  WHERE ta.id = p_assignment_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found'; END IF;
  IF NOT (public.is_active_admin() OR v_rec.employee_id = v_caller) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  UPDATE public.task_assignments
  SET status = 'COMPLETED',
      completion_outcome = p_outcome,
      completion_remarks = p_remarks,
      completed_at = now(),
      completed_by = v_caller,
      version = version + 1
  WHERE id = p_assignment_id;

  UPDATE public.reminder_queue SET status = 'DONE', lease_expires_at = NULL WHERE assignment_id = p_assignment_id;

  FOR v_adm IN SELECT id FROM public.profiles WHERE role = 'ADMIN' AND is_active = true LOOP
    INSERT INTO public.notifications (employee_id, assignment_id, type, title, body)
    VALUES (v_adm.id, p_assignment_id, 'TASK_COMPLETED', 'Task Completed: ' || v_rec.title, p_outcome || ' — ' || p_remarks);
  END LOOP;

  INSERT INTO public.activity_logs (actor_id, assignment_id, action, details)
  VALUES (v_caller, p_assignment_id, 'ASSIGNMENT_COMPLETED', jsonb_build_object('outcome', p_outcome));
END;
$$;

-- Transactional RPC: Request or Apply Reschedule
CREATE OR REPLACE FUNCTION public.reschedule_assignment(
  p_assignment_id UUID,
  p_new_due_at TIMESTAMPTZ,
  p_reason TEXT
)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_is_admin BOOLEAN := public.is_active_admin();
  v_rec RECORD;
  v_req_approval BOOLEAN := true;
  v_next_rem TIMESTAMPTZ;
BEGIN
  IF NOT public.is_active_user() THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF trim(COALESCE(p_reason, '')) = '' THEN RAISE EXCEPTION 'Reason is required'; END IF;

  SELECT ta.*, t.is_personal, t.title INTO v_rec
  FROM public.task_assignments ta JOIN public.tasks t ON t.id = ta.task_id
  WHERE ta.id = p_assignment_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found'; END IF;
  IF NOT (v_is_admin OR v_rec.employee_id = v_caller) THEN RAISE EXCEPTION 'Forbidden'; END IF;

  SELECT require_reschedule_approval INTO v_req_approval FROM public.settings WHERE id = 1;

  IF v_is_admin OR v_rec.is_personal OR NOT COALESCE(v_req_approval, true) THEN
    v_next_rem := public.next_working_reminder_at(p_new_due_at, v_rec.reminder_interval_minutes);
    UPDATE public.task_assignments
    SET due_at = p_new_due_at,
        status = CASE WHEN p_new_due_at > now() THEN 'SCHEDULED'::public.assignment_status ELSE 'PENDING'::public.assignment_status END,
        version = version + 1
    WHERE id = p_assignment_id;

    UPDATE public.reminder_queue
    SET next_reminder_at = v_next_rem, status = 'ACTIVE', lease_expires_at = NULL
    WHERE assignment_id = p_assignment_id;

    INSERT INTO public.reschedule_requests (assignment_id, requested_by, previous_due_at, requested_due_at, reason, status, reviewed_by, reviewed_at)
    VALUES (p_assignment_id, v_caller, v_rec.due_at, p_new_due_at, p_reason, 'APPROVED', v_caller, now());

    INSERT INTO public.activity_logs (actor_id, assignment_id, action, details)
    VALUES (v_caller, p_assignment_id, 'ASSIGNMENT_RESCHEDULED', jsonb_build_object('reason', p_reason, 'new_due_at', p_new_due_at));
    RETURN 'APPLIED';
  ELSE
    INSERT INTO public.reschedule_requests (assignment_id, requested_by, previous_due_at, requested_due_at, reason, status)
    VALUES (p_assignment_id, v_caller, v_rec.due_at, p_new_due_at, p_reason, 'PENDING');
    RETURN 'REQUESTED';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_reschedule_request(
  p_request_id UUID,
  p_approve BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_req RECORD;
  v_next_rem TIMESTAMPTZ;
BEGIN
  IF NOT public.is_active_admin() THEN RAISE EXCEPTION 'Admin required'; END IF;
  SELECT * INTO v_req FROM public.reschedule_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'PENDING' THEN RAISE EXCEPTION 'Pending request not found'; END IF;

  UPDATE public.reschedule_requests
  SET status = CASE WHEN p_approve THEN 'APPROVED'::public.reschedule_status ELSE 'REJECTED'::public.reschedule_status END,
      reviewed_by = auth.uid(), reviewed_at = now()
  WHERE id = p_request_id;

  IF p_approve THEN
    v_next_rem := public.next_working_reminder_at(v_req.requested_due_at, 90);
    UPDATE public.task_assignments SET due_at = v_req.requested_due_at, status = 'SCHEDULED', version = version + 1 WHERE id = v_req.assignment_id;
    UPDATE public.reminder_queue SET next_reminder_at = v_next_rem, status = 'ACTIVE', lease_expires_at = NULL WHERE assignment_id = v_req.assignment_id;
  END IF;
END;
$$;

-- Admin assignment lifecycle RPCs
CREATE OR REPLACE FUNCTION public.cancel_assignment(p_assignment_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.is_active_admin() THEN RAISE EXCEPTION 'Admin required'; END IF;
  UPDATE public.task_assignments SET status = 'CANCELLED', cancelled_at = now(), version = version + 1 WHERE id = p_assignment_id;
  UPDATE public.reminder_queue SET status = 'DONE', lease_expires_at = NULL WHERE assignment_id = p_assignment_id;
  INSERT INTO public.activity_logs (actor_id, assignment_id, action) VALUES (auth.uid(), p_assignment_id, 'ASSIGNMENT_CANCELLED');
END;
$$;

CREATE OR REPLACE FUNCTION public.reopen_assignment(p_assignment_id UUID, p_new_due_at TIMESTAMPTZ DEFAULT now())
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.is_active_admin() THEN RAISE EXCEPTION 'Admin required'; END IF;
  UPDATE public.task_assignments SET status = 'PENDING', due_at = p_new_due_at, completed_at = NULL, completed_by = NULL, version = version + 1 WHERE id = p_assignment_id;
  UPDATE public.reminder_queue SET status = 'ACTIVE', next_reminder_at = public.next_working_reminder_at(p_new_due_at, 90), lease_expires_at = NULL WHERE assignment_id = p_assignment_id;
  INSERT INTO public.activity_logs (actor_id, assignment_id, action) VALUES (auth.uid(), p_assignment_id, 'ASSIGNMENT_REOPENED');
END;
$$;

-- Scheduler Job Claiming (concurrency-safe with SKIP LOCKED)
CREATE OR REPLACE FUNCTION public.claim_reminder_jobs(p_batch_size INTEGER DEFAULT 25)
RETURNS TABLE (
  queue_id UUID,
  assignment_id UUID,
  employee_id UUID,
  task_title TEXT,
  customer_name TEXT,
  due_at TIMESTAMPTZ,
  reminder_interval_minutes INTEGER,
  reminder_count INTEGER,
  next_reminder_at TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  WITH picked AS (
    SELECT rq.id
    FROM public.reminder_queue rq
    JOIN public.task_assignments ta ON ta.id = rq.assignment_id
    JOIN public.profiles p ON p.id = ta.employee_id
    WHERE rq.status = 'ACTIVE'
      AND rq.next_reminder_at <= now()
      AND (rq.lease_expires_at IS NULL OR rq.lease_expires_at < now())
      AND ta.status IN ('SCHEDULED', 'PENDING')
      AND p.is_active = true
    ORDER BY rq.next_reminder_at ASC
    LIMIT p_batch_size
    FOR UPDATE OF rq SKIP LOCKED
  ),
  leased AS (
    UPDATE public.reminder_queue rq
    SET lease_expires_at = now() + interval '2 minutes'
    FROM picked
    WHERE rq.id = picked.id
    RETURNING rq.id, rq.assignment_id, rq.reminder_count, rq.next_reminder_at
  )
  SELECT l.id, l.assignment_id, ta.employee_id, t.title, t.customer_name,
         ta.due_at, ta.reminder_interval_minutes, l.reminder_count, l.next_reminder_at
  FROM leased l
  JOIN public.task_assignments ta ON ta.id = l.assignment_id
  JOIN public.tasks t ON t.id = ta.task_id;
END;
$$;
