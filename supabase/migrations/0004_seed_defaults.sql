-- TechVue Sales — 0004_seed_defaults.sql
-- Default working hours (Asia/Kolkata), task categories, settings, and scheduler_health.

-- 1. Company Working Hours (0=Sun..6=Sat)
INSERT INTO public.working_hours (day_of_week, is_working_day, open_time, close_time) VALUES
  (0, false, '09:30:00', '18:30:00'), -- Sunday (Closed)
  (1, true,  '09:30:00', '18:30:00'), -- Monday
  (2, true,  '09:30:00', '18:30:00'), -- Tuesday
  (3, true,  '09:30:00', '18:30:00'), -- Wednesday
  (4, true,  '09:30:00', '18:30:00'), -- Thursday
  (5, true,  '09:30:00', '18:30:00'), -- Friday
  (6, true,  '09:30:00', '17:00:00')  -- Saturday
ON CONFLICT (day_of_week) DO NOTHING;

-- 2. Default Task Categories
INSERT INTO public.task_categories (name, color, is_default, sort_order) VALUES
  ('Customer call', '#0047B3', true, 10),
  ('Customer visit', '#009A3E', true, 20),
  ('Quotation follow-up', '#0B5E28', true, 30),
  ('Payment follow-up', '#D97706', true, 40),
  ('Payment collection', '#B45309', true, 50),
  ('Customer meeting', '#1D4ED8', true, 60),
  ('Product demonstration', '#059669', true, 70),
  ('Delivery follow-up', '#0284C7', true, 80),
  ('Sales enquiry', '#7C3AED', true, 90),
  ('Email follow-up', '#4F46E5', true, 100),
  ('Order confirmation', '#15803D', true, 110),
  ('Internal work', '#475569', true, 120),
  ('Custom task', '#64748B', true, 130)
ON CONFLICT (name) DO NOTHING;

-- 3. Singleton Settings & Scheduler Health
INSERT INTO public.settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.scheduler_health (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
