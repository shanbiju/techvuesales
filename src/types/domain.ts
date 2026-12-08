export type UserRole = 'ADMIN' | 'STAFF';

export type TaskPriority = 'normal' | 'high' | 'urgent';

export type AssignmentStatus = 'scheduled' | 'pending' | 'overdue' | 'completed' | 'cancelled';

export type RescheduleDecision = 'pending' | 'approved' | 'rejected';

export interface Profile {
  id: string;
  employee_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  department: string;
  designation: string;
  avatar_url: string | null;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
}

export interface Customer {
  id: string;
  customer_code: string;
  name: string;
  company_name: string | null;
  contact_person: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskCategory {
  id: string;
  name: string;
  color: string;
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface Task {
  id: string;
  task_code: string;
  title: string;
  category_id: string;
  customer_id: string | null;
  customer_name_snapshot: string | null;
  customer_phone_snapshot: string | null;
  customer_email_snapshot: string | null;
  customer_location_snapshot: string | null;
  description: string | null;
  instructions: string | null;
  priority: TaskPriority;
  is_personal: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TaskAssignment {
  id: string;
  task_id: string;
  employee_id: string;
  assigned_by: string;
  assigned_at: string;
  original_due_at: string;
  due_at: string;
  status: AssignmentStatus;
  estimated_duration_minutes: number | null;
  reminder_interval_minutes: number;
  completion_outcome: string | null;
  completion_remarks: string | null;
  completed_at: string | null;
  completed_by: string | null;
  cancelled_at: string | null;
  updated_at: string;
  version: number;
  // Joined fields
  task?: Task;
  employee?: Profile;
  category?: TaskCategory;
}

export interface ReminderQueueItem {
  id: string;
  assignment_id: string;
  next_reminder_at: string;
  last_reminder_at: string | null;
  reminder_count: number;
  status: 'active' | 'paused' | 'completed' | 'cancelled';
  retry_count: number;
}

export interface AppNotification {
  id: string;
  employee_id: string;
  assignment_id: string | null;
  type: string;
  title: string;
  body: string;
  deep_link: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface WorkingHourRule {
  day_of_week: number; // 0=Sun..6=Sat
  is_working_day: boolean;
  open_time: string; // HH:MM:SS
  close_time: string; // HH:MM:SS
  lunch_start: string | null;
  lunch_end: string | null;
}

export interface HolidayRule {
  id: string;
  holiday_date: string; // YYYY-MM-DD
  name: string;
  is_exceptional_working_day: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  app_name: string;
  timezone: string;
  date_format: string;
  time_format: '12h' | '24h';
  default_reminder_interval_minutes: number;
  routine_reminders_enabled: boolean;
  auto_carry_forward: boolean;
  require_reschedule_approval: boolean;
  require_completion_remarks: boolean;
  allow_staff_rescheduling: boolean;
  morning_summary_enabled: boolean;
  morning_summary_time: string;
  closing_summary_enabled: boolean;
  closing_summary_time: string;
  overdue_escalation_enabled: boolean;
  generic_push_content: boolean;
}

export interface RescheduleRequest {
  id: string;
  assignment_id: string;
  requested_by: string;
  previous_due_at: string;
  requested_due_at: string;
  reason: string;
  status: RescheduleDecision;
  reviewed_by: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SchedulerHealth {
  id: number;
  last_run_at: string | null;
  last_success_at: string | null;
  jobs_claimed: number;
  jobs_processed: number;
  jobs_failed: number;
  last_error: string | null;
}
