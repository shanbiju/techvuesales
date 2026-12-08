-- TechVue Sales: Default Working Hours (Asia/Kolkata), Task Categories, Settings & Scheduler Health

INSERT INTO public.working_hours (day_of_week, is_working_day, open_time, close_time) VALUES
  (0, false, '09:30', '17:00'), -- Sunday closed
  (1, true,  '09:30', '18:30'), -- Monday
  (2, true,  '09:30', '18:30'), -- Tuesday
  (3, true,  '09:30', '18:30'), -- Wednesday
  (4, true,  '09:30', '18:30'), -- Thursday
  (5, true,  '09:30', '18:30'), -- Friday
  (6, true,  '09:30', '17:00')  -- Saturday
ON CONFLICT (day_of_week) DO NOTHING;

INSERT INTO public.task_categories (name, color, is_default) VALUES
  ('Customer call', '#2563EB', true),
  ('Customer visit', '#0EA5E9', true),
  ('Quotation follow-up', '#8B5CF6', true),
  ('Payment follow-up', '#F59E0B', true),
  ('Payment collection', '#10B981', true),
  ('Customer meeting', '#6366F1', true),
  ('Product demonstration', '#EC4899', true),
  ('Delivery follow-up', '#14B8A6', true),
  ('Sales enquiry', '#3B82F6', true),
  ('Email follow-up', '#64748B', true),
  ('Order confirmation', '#22C55E', true),
  ('Internal work', '#475569', true),
  ('Custom task', '#7C3AED', true)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.scheduler_health (id, last_status) VALUES (1, 'INITIALIZED') ON CONFLICT (id) DO NOTHING;

-- Note: After deploying Edge Functions in Supabase Cloud, enable pg_cron & pg_net in Dashboard
-- and schedule a 1-minute job that invokes process-reminders ONLY when due jobs exist:
-- SELECT cron.schedule('techvue-reminder-tick', '* * * * *', $$
--   DO $body$
--   BEGIN
--     IF EXISTS (SELECT 1 FROM public.reminder_queue WHERE status = 'ACTIVE' AND next_reminder_at <= now()) THEN
--       PERFORM net.http_post(
--         url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/process-reminders',
--         headers := jsonb_build_object('Content-Type', 'application/json', 'X-Scheduler-Secret', 'YOUR_SCHEDULER_SECRET')
--       );
--     END IF;
--   END $body$;
-- $$);
