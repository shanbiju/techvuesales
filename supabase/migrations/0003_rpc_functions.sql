-- TechVue Sales — 0003_rpc_functions.sql
-- Centralized Asia/Kolkata working hours, transactional task RPCs, and reminder claiming.

-- 1. Centralized Working-Hours Calculation (Asia/Kolkata)
CREATE OR REPLACE FUNCTION public.is_working_time_ist(ts_utc timestamptz)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  ist_ts timestamp;
  ist_date date;
  ist_time time;
  dow integer;
  hol record;
  wh record;
BEGIN
  ist_ts := ts_utc AT TIME ZONE 'Asia/Kolkata';
  ist_date := ist_ts::date;
  ist_time := ist_ts::time;
  dow := EXTRACT(DOW FROM ist_ts)::integer;

  SELECT * INTO hol FROM public.holidays WHERE holiday_date = ist_date;
  IF FOUND THEN
    IF NOT hol.is_exceptional_working_day THEN
      RETURN false;
    END IF;
    RETURN ist_time >= COALESCE(hol.open_time, '09:30:00'::time)
       AND ist_time <= COALESCE(hol.close_time, '18:30:00'::time);
  END IF;

  SELECT * INTO wh FROM public.working_hours WHERE day_of_week = dow;
  IF NOT FOUND OR NOT wh.is_working_day THEN
    RETURN false;
  END IF;

  IF ist_time < wh.open_time OR ist_time > wh.close_time THEN
    RETURN false;
  END IF;

  IF wh.lunch_start IS NOT NULL AND wh.lunch_end IS NOT NULL THEN
    IF ist_time > wh.lunch_start AND ist_time < wh.lunch_end THEN
      RETURN false;
    END IF;
  END IF;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.next_working_opening_ist(after_ts_utc timestamptz)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  ist_ts timestamp;
  cand_date date;
  ist_time time;
  dow integer;
  hol record;
  wh record;
  open_t time;
  close_t time;
  i integer;
BEGIN
  ist_ts := after_ts_utc AT TIME ZONE 'Asia/Kolkata';
  cand_date := ist_ts::date;
  ist_time := ist_ts::time;

  FOR i IN 0..30 LOOP
    dow := EXTRACT(DOW FROM cand_date)::integer;
    open_t := NULL;
    close_t := NULL;

    SELECT * INTO hol FROM public.holidays WHERE holiday_date = cand_date;
    IF FOUND THEN
      IF hol.is_exceptional_working_day THEN
        open_t := COALESCE(hol.open_time, '09:30:00'::time);
        close_t := COALESCE(hol.close_time, '18:30:00'::time);
      END IF;
    ELSE
      SELECT * INTO wh FROM public.working_hours WHERE day_of_week = dow;
      IF FOUND AND wh.is_working_day THEN
        open_t := wh.open_time;
        close_t := wh.close_time;
      END IF;
    END IF;

    IF open_t IS NOT NULL THEN
      IF i = 0 THEN
        IF ist_time <= open_t THEN
          RETURN (cand_date::timestamp + open_t) AT TIME ZONE 'Asia/Kolkata';
        ELSIF ist_time <= close_t THEN
          RETURN after_ts_utc;
        END IF;
      ELSE
        RETURN (cand_date::timestamp + open_t) AT TIME ZONE 'Asia/Kolkata';
      END IF;
    END IF;

    cand_date := cand_date + 1;
  END LOOP;

  RETURN after_ts_utc + interval '1 day';
END;
$$;

-- 2. Create Task with Independent Assignments (Transactional)
CREATE OR REPLACE FUNCTION public.create_task_with_assignments(
  p_title text,
  p_category_id uuid,
  p_customer_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_customer_location text,
  p_description text,
  p_instructions text,
  p_priority text,
  p_due_at timestamptz,
  p_estimated_duration_minutes integer,
  p_reminder_interval_minutes integer,
  p_employee_ids uuid[],
  p_is_personal boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_task_id uuid;
  v_emp_id uuid;
  v_target_ids uuid[];
  v_assignment_id uuid;
  v_first_reminder timestamptz;
  v_created_assignments uuid[] := ARRAY[]::uuid[];
BEGIN
  IF v_caller IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF public.user_must_change_password() THEN
    RAISE EXCEPTION 'Password change required before performing this action';
  END IF;

  IF p_is_personal THEN
    v_target_ids := ARRAY[v_caller];
  ELSE
    IF NOT v_is_admin THEN
      RAISE EXCEPTION 'Only administrators can assign tasks to other employees';
    END IF;
    IF p_employee_ids IS NULL OR array_length(p_employee_ids, 1) IS NULL THEN
      RAISE EXCEPTION 'At least one active employee must be selected';
    END IF;
    SELECT array_agg(id) INTO v_target_ids
    FROM public.profiles
    WHERE id = ANY(p_employee_ids) AND is_active = true;
    IF v_target_ids IS NULL OR array_length(v_target_ids, 1) IS NULL THEN
      RAISE EXCEPTION 'No active employees found in selection';
    END IF;
  END IF;

  INSERT INTO public.tasks (
    title, category_id, customer_id,
    customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot, customer_location_snapshot,
    description, instructions, priority, is_personal, created_by
  )
  VALUES (
    trim(p_title), p_category_id, p_customer_id,
    p_customer_name, p_customer_phone, p_customer_email, p_customer_location,
    p_description, p_instructions, COALESCE(p_priority, 'normal'), p_is_personal, v_caller
  )
  RETURNING id INTO v_task_id;

  v_first_reminder := public.next_working_opening_ist(p_due_at);

  FOREACH v_emp_id IN ARRAY v_target_ids LOOP
    INSERT INTO public.task_assignments (
      task_id, employee_id, assigned_by, original_due_at, due_at,
      status, estimated_duration_minutes, reminder_interval_minutes
    )
    VALUES (
      v_task_id, v_emp_id, v_caller, p_due_at, p_due_at,
      CASE WHEN p_due_at <= now() THEN 'pending' ELSE 'scheduled' END,
      p_estimated_duration_minutes,
      COALESCE(p_reminder_interval_minutes, 90)
    )
    RETURNING id INTO v_assignment_id;

    v_created_assignments := array_append(v_created_assignments, v_assignment_id);

    INSERT INTO public.reminder_queue (assignment_id, next_reminder_at, status)
    VALUES (v_assignment_id, v_first_reminder, 'active');

    IF v_emp_id <> v_caller THEN
      INSERT INTO public.notifications (employee_id, assignment_id, type, title, body, deep_link)
      VALUES (
        v_emp_id, v_assignment_id, 'task_assigned',
        'New Task Assigned: ' || trim(p_title),
        'Scheduled for ' || to_char(p_due_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH12:MI AM'),
        '/tasks?assignment=' || v_assignment_id::text
      );
    END IF;
  END LOOP;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_caller,
    CASE WHEN p_is_personal THEN 'personal_task_created' ELSE 'task_assigned' END,
    'task',
    v_task_id,
    jsonb_build_object('assignment_count', array_length(v_created_assignments, 1), 'due_at', p_due_at)
  );

  RETURN jsonb_build_object('task_id', v_task_id, 'assignment_ids', v_created_assignments);
END;
$$;

-- 3. Complete Assignment (stops future reminders for THIS employee only)
CREATE OR REPLACE FUNCTION public.complete_assignment(
  p_assignment_id uuid,
  p_outcome text,
  p_remarks text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_row public.task_assignments%ROWTYPE;
  v_task_title text;
  v_emp_name text;
  v_admin record;
BEGIN
  IF v_caller IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF char_length(trim(COALESCE(p_remarks, ''))) < 2 THEN
    RAISE EXCEPTION 'Completion remarks are required';
  END IF;

  SELECT * INTO v_row FROM public.task_assignments WHERE id = p_assignment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assignment not found';
  END IF;
  IF NOT v_is_admin AND v_row.employee_id <> v_caller THEN
    RAISE EXCEPTION 'Unauthorized to complete another employee assignment';
  END IF;
  IF v_row.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Assignment is already %', v_row.status;
  END IF;

  UPDATE public.task_assignments
  SET status = 'completed',
      completion_outcome = trim(p_outcome),
      completion_remarks = trim(p_remarks),
      completed_at = now(),
      completed_by = v_caller,
      version = version + 1
  WHERE id = p_assignment_id;

  UPDATE public.reminder_queue
  SET status = 'completed', lease_expires_at = NULL
  WHERE assignment_id = p_assignment_id;

  SELECT title INTO v_task_title FROM public.tasks WHERE id = v_row.task_id;
  SELECT full_name INTO v_emp_name FROM public.profiles WHERE id = v_row.employee_id;

  -- Notify active administrators
  FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'ADMIN' AND is_active = true AND id <> v_caller LOOP
    INSERT INTO public.notifications (employee_id, assignment_id, type, title, body, deep_link)
    VALUES (
      v_admin.id, p_assignment_id, 'task_completed',
      'Task Completed: ' || v_task_title,
      v_emp_name || ' completed with outcome: ' || trim(p_outcome),
      '/tasks?assignment=' || p_assignment_id::text
    );
  END LOOP;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_caller, 'assignment_completed', 'task_assignment', p_assignment_id,
    jsonb_build_object('outcome', p_outcome, 'remarks', p_remarks));

  RETURN jsonb_build_object('status', 'completed', 'assignment_id', p_assignment_id);
END;
$$;

-- 4. Reschedule Assignment (Direct for Admin or personal tasks; preserves original_due_at)
CREATE OR REPLACE FUNCTION public.reschedule_assignment(
  p_assignment_id uuid,
  p_new_due_at timestamptz,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_row public.task_assignments%ROWTYPE;
  v_is_personal boolean;
  v_next_rem timestamptz;
BEGIN
  IF v_caller IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF char_length(trim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'Rescheduling reason is required';
  END IF;

  SELECT ta.* INTO v_row FROM public.task_assignments ta WHERE ta.id = p_assignment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assignment not found';
  END IF;

  SELECT is_personal INTO v_is_personal FROM public.tasks WHERE id = v_row.task_id;
  IF NOT v_is_admin AND (v_row.employee_id <> v_caller OR NOT v_is_personal) THEN
    RAISE EXCEPTION 'Assigned tasks require administrator approval to reschedule';
  END IF;

  UPDATE public.task_assignments
  SET due_at = p_new_due_at,
      status = CASE WHEN p_new_due_at <= now() THEN 'pending' ELSE 'scheduled' END,
      version = version + 1
  WHERE id = p_assignment_id;

  v_next_rem := public.next_working_opening_ist(p_new_due_at);
  UPDATE public.reminder_queue
  SET next_reminder_at = v_next_rem, status = 'active', lease_expires_at = NULL, retry_count = 0
  WHERE assignment_id = p_assignment_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_caller, 'assignment_rescheduled', 'task_assignment', p_assignment_id,
    jsonb_build_object('previous_due_at', v_row.due_at, 'new_due_at', p_new_due_at, 'reason', p_reason));

  RETURN jsonb_build_object('status', 'rescheduled', 'due_at', p_new_due_at);
END;
$$;

-- 5. Request Reschedule (Staff for Admin-assigned tasks)
CREATE OR REPLACE FUNCTION public.request_reschedule(
  p_assignment_id uuid,
  p_requested_due_at timestamptz,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_row public.task_assignments%ROWTYPE;
  v_req_id uuid;
  v_admin record;
BEGIN
  IF v_caller IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  SELECT * INTO v_row FROM public.task_assignments WHERE id = p_assignment_id;
  IF NOT FOUND OR v_row.employee_id <> v_caller THEN
    RAISE EXCEPTION 'Assignment not found';
  END IF;

  INSERT INTO public.reschedule_requests (assignment_id, requested_by, previous_due_at, requested_due_at, reason)
  VALUES (p_assignment_id, v_caller, v_row.due_at, p_requested_due_at, trim(p_reason))
  RETURNING id INTO v_req_id;

  FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'ADMIN' AND is_active = true LOOP
    INSERT INTO public.notifications (employee_id, assignment_id, type, title, body, deep_link)
    VALUES (v_admin.id, p_assignment_id, 'reschedule_requested', 'Reschedule Request', trim(p_reason), '/tasks');
  END LOOP;

  RETURN v_req_id;
END;
$$;

-- 6. Review Reschedule Request (Admin)
CREATE OR REPLACE FUNCTION public.review_reschedule_request(
  p_request_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_req public.reschedule_requests%ROWTYPE;
  v_next_rem timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can review reschedule requests';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision';
  END IF;

  SELECT * INTO v_req FROM public.reschedule_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Pending reschedule request not found';
  END IF;

  UPDATE public.reschedule_requests
  SET status = p_decision, reviewed_by = v_caller, review_note = p_note, reviewed_at = now()
  WHERE id = p_request_id;

  IF p_decision = 'approved' THEN
    UPDATE public.task_assignments
    SET due_at = v_req.requested_due_at,
        status = CASE WHEN v_req.requested_due_at <= now() THEN 'pending' ELSE 'scheduled' END,
        version = version + 1
    WHERE id = v_req.assignment_id;

    v_next_rem := public.next_working_opening_ist(v_req.requested_due_at);
    UPDATE public.reminder_queue
    SET next_reminder_at = v_next_rem, status = 'active', lease_expires_at = NULL
    WHERE assignment_id = v_req.assignment_id;
  END IF;

  INSERT INTO public.notifications (employee_id, assignment_id, type, title, body, deep_link)
  VALUES (
    v_req.requested_by, v_req.assignment_id, 'reschedule_reviewed',
    'Reschedule Request ' || initcap(p_decision),
    COALESCE(p_note, 'Your reschedule request was ' || p_decision),
    '/tasks'
  );

  RETURN jsonb_build_object('status', p_decision);
END;
$$;

-- 7. Cancel, Reopen, Reassign (Admin)
CREATE OR REPLACE FUNCTION public.cancel_assignment(p_assignment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin required'; END IF;
  UPDATE public.task_assignments SET status = 'cancelled', cancelled_at = now(), version = version + 1 WHERE id = p_assignment_id;
  UPDATE public.reminder_queue SET status = 'cancelled', lease_expires_at = NULL WHERE assignment_id = p_assignment_id;
  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id) VALUES (auth.uid(), 'assignment_cancelled', 'task_assignment', p_assignment_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.reopen_assignment(p_assignment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_due timestamptz;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin required'; END IF;
  UPDATE public.task_assignments
  SET status = CASE WHEN due_at <= now() THEN 'pending' ELSE 'scheduled' END,
      completed_at = NULL, completed_by = NULL, completion_outcome = NULL, completion_remarks = NULL,
      version = version + 1
  WHERE id = p_assignment_id
  RETURNING due_at INTO v_due;

  UPDATE public.reminder_queue
  SET status = 'active', next_reminder_at = public.next_working_opening_ist(GREATEST(v_due, now())), lease_expires_at = NULL
  WHERE assignment_id = p_assignment_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id) VALUES (auth.uid(), 'assignment_reopened', 'task_assignment', p_assignment_id);
END;
$$;

-- 8. Claim Due Reminder Jobs (Called by Edge Function with service_role)
CREATE OR REPLACE FUNCTION public.claim_reminder_jobs(p_batch_size integer DEFAULT 25, p_lease_seconds integer DEFAULT 60)
RETURNS TABLE (
  queue_id uuid,
  assignment_id uuid,
  employee_id uuid,
  employee_name text,
  task_id uuid,
  task_title text,
  due_at timestamptz,
  original_due_at timestamptz,
  reminder_interval_minutes integer,
  reminder_count integer,
  next_reminder_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  WITH eligible AS (
    SELECT rq.id
    FROM public.reminder_queue rq
    JOIN public.task_assignments ta ON ta.id = rq.assignment_id
    JOIN public.profiles p ON p.id = ta.employee_id
    WHERE rq.status = 'active'
      AND rq.next_reminder_at <= now()
      AND (rq.lease_expires_at IS NULL OR rq.lease_expires_at < now())
      AND rq.retry_count < 5
      AND ta.status IN ('scheduled', 'pending', 'overdue')
      AND p.is_active = true
    ORDER BY rq.next_reminder_at ASC
    LIMIT p_batch_size
    FOR UPDATE OF rq SKIP LOCKED
  ),
  claimed AS (
    UPDATE public.reminder_queue rq
    SET lease_expires_at = now() + make_interval(secs => p_lease_seconds)
    FROM eligible e
    WHERE rq.id = e.id
    RETURNING rq.*
  )
  SELECT
    c.id, ta.id, ta.employee_id, p.full_name, t.id, t.title,
    ta.due_at, ta.original_due_at, ta.reminder_interval_minutes, c.reminder_count, c.next_reminder_at
  FROM claimed c
  JOIN public.task_assignments ta ON ta.id = c.assignment_id
  JOIN public.tasks t ON t.id = ta.task_id
  JOIN public.profiles p ON p.id = ta.employee_id;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_reminder_jobs(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_reminder_jobs(integer, integer) TO service_role;
