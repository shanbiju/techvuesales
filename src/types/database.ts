export type UserRole = 'ADMIN' | 'STAFF';
export type TaskPriority = 'NORMAL' | 'HIGH' | 'URGENT';
export type AssignmentStatus = 'SCHEDULED' | 'PENDING' | 'COMPLETED' | 'CANCELLED';

export interface Profile {
  id: string;
  employee_id: string;
  full_name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  avatar_url: string | null;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  company_name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  created_at: string;
}

export interface TaskCategory {
  id: string;
  name: string;
  color: string;
  is_active: boolean;
}

export interface TaskAssignmentRow {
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
  task: {
    id: string;
    title: string;
    category_id: string | null;
    customer_id: string | null;
    customer_name: string;
    customer_phone: string;
    customer_email: string;
    customer_location: string;
    description: string;
    instructions: string;
    priority: TaskPriority;
    is_personal: boolean;
    category?: { name: string; color: string } | null;
  };
  employee?: { full_name: string; employee_id: string } | null;
}

export interface NotificationItem {
  id: string;
  employee_id: string;
  assignment_id: string | null;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface WorkingHourRule {
  day_of_week: number;
  is_working_day: boolean;
  open_time: string;
  close_time: string;
}

export interface HolidayRule {
  id: string;
  holiday_date: string;
  name: string;
  is_working_override: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  timezone: string;
  default_reminder_interval_minutes: number;
  routine_reminders_enabled: boolean;
  auto_carry_forward: boolean;
  allow_staff_reschedule: boolean;
  require_reschedule_approval: boolean;
  require_completion_remarks: boolean;
  morning_summary_enabled: boolean;
  closing_summary_enabled: boolean;
  overdue_escalation_enabled: boolean;
  generic_lockscreen_push: boolean;
}
