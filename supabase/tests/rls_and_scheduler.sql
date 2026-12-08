-- TechVue Sales: SQL Verification Script for Working Hours & Schema Integrity
BEGIN;
  -- Verify Monday 09:30 IST returns exact same timestamp
  SELECT assert_mon_open FROM (
    SELECT (public.next_working_reminder_at('2026-12-07T04:00:00Z'::timestamptz, 90) = '2026-12-07T04:00:00Z'::timestamptz) AS assert_mon_open
  ) t WHERE assert_mon_open = true;

  -- Verify Saturday 17:30 IST carries forward to Monday 09:30 IST
  SELECT assert_carry_forward FROM (
    SELECT (public.next_working_reminder_at('2026-12-12T12:00:00Z'::timestamptz, 90) = '2026-12-14T04:00:00Z'::timestamptz) AS assert_carry_forward
  ) t WHERE assert_carry_forward = true;
ROLLBACK;
