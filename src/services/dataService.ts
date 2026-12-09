/**
 * TechVue Sales — Unified Data & Business Logic Service
 *
 * Uses Supabase PostgreSQL + RPCs + Edge Functions when configured.
 * Falls back to a clearly labeled Local Preview Store (localStorage) ONLY when
 * VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY are not set.
 */

import { supabase } from '@/lib/supabase';
import { isSupabaseConfigured } from '@/lib/env';
import {
  DEFAULT_WORKING_HOURS,
  computeNextReminderUtc,
  nextWorkingOpeningIst,
} from '@/utils/workingHours';
import type {
  ActivityLog,
  AppNotification,
  CompanySettings,
  Customer,
  HolidayRule,
  Profile,
  ReminderQueueItem,
  RescheduleRequest,
  SchedulerHealth,
  Task,
  TaskAssignment,
  TaskCategory,
  TaskPriority,
  UserRole,
  WorkingHourRule,
} from '@/types/domain';

const LOCAL_DB_KEY = 'techvue-sales-local-db-v1';

interface LocalDbState {
  profiles: Profile[];
  passwords: Record<string, string>; // Only in local preview mode
  customers: Customer[];
  categories: TaskCategory[];
  tasks: Task[];
  assignments: TaskAssignment[];
  reminders: ReminderQueueItem[];
  notifications: AppNotification[];
  rescheduleRequests: RescheduleRequest[];
  workingHours: WorkingHourRule[];
  holidays: HolidayRule[];
  settings: CompanySettings;
  activityLogs: ActivityLog[];
  schedulerHealth: SchedulerHealth;
}

const DEFAULT_CATEGORIES: TaskCategory[] = [
  { id: 'cat-1', name: 'Customer call', color: '#0047B3', is_default: true, is_active: true, sort_order: 10 },
  { id: 'cat-2', name: 'Customer visit', color: '#009A3E', is_default: true, is_active: true, sort_order: 20 },
  { id: 'cat-3', name: 'Quotation follow-up', color: '#0B5E28', is_default: true, is_active: true, sort_order: 30 },
  { id: 'cat-4', name: 'Payment follow-up', color: '#D97706', is_default: true, is_active: true, sort_order: 40 },
  { id: 'cat-5', name: 'Payment collection', color: '#B45309', is_default: true, is_active: true, sort_order: 50 },
  { id: 'cat-6', name: 'Customer meeting', color: '#1D4ED8', is_default: true, is_active: true, sort_order: 60 },
  { id: 'cat-7', name: 'Product demonstration', color: '#059669', is_default: true, is_active: true, sort_order: 70 },
  { id: 'cat-8', name: 'Delivery follow-up', color: '#0284C7', is_default: true, is_active: true, sort_order: 80 },
  { id: 'cat-9', name: 'Sales enquiry', color: '#7C3AED', is_default: true, is_active: true, sort_order: 90 },
  { id: 'cat-10', name: 'Email follow-up', color: '#4F46E5', is_default: true, is_active: true, sort_order: 100 },
  { id: 'cat-11', name: 'Order confirmation', color: '#15803D', is_default: true, is_active: true, sort_order: 110 },
  { id: 'cat-12', name: 'Internal work', color: '#475569', is_default: true, is_active: true, sort_order: 120 },
  { id: 'cat-13', name: 'Custom task', color: '#64748B', is_default: true, is_active: true, sort_order: 130 },
];

function createInitialLocalDb(): LocalDbState {
  const now = new Date();
  const nowIso = now.toISOString();
  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60_000).toISOString();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60_000).toISOString();

  const adminId = '00000000-0000-0000-0000-000000000001';
  const staff1Id = '00000000-0000-0000-0000-000000000002';
  const staff2Id = '00000000-0000-0000-0000-000000000003';

  const profiles: Profile[] = [
    {
      id: adminId,
      employee_id: 'TV001',
      full_name: 'Rajesh Kumar',
      email: 'admin@techvue.local',
      phone: '+91 98765 43210',
      department: 'Management',
      designation: 'Sales Administrator',
      avatar_url: null,
      role: 'ADMIN',
      is_active: true,
      must_change_password: false,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: nowIso,
    },
    {
      id: staff1Id,
      employee_id: 'TV002',
      full_name: 'Ananya Sharma',
      email: 'ananya@techvue.local',
      phone: '+91 98765 43211',
      department: 'Field Sales',
      designation: 'Senior Sales Executive',
      avatar_url: null,
      role: 'STAFF',
      is_active: true,
      must_change_password: false,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: nowIso,
    },
    {
      id: staff2Id,
      employee_id: 'TV003',
      full_name: 'Vikram Nair',
      email: 'vikram@techvue.local',
      phone: '+91 98765 43212',
      department: 'Inside Sales',
      designation: 'Sales Executive',
      avatar_url: null,
      role: 'STAFF',
      is_active: true,
      must_change_password: false,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: nowIso,
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust-1',
      customer_code: 'CUST-0001',
      name: 'Apex Manufacturing Pvt Ltd',
      company_name: 'Apex Manufacturing Pvt Ltd',
      contact_person: 'Suresh Menon',
      phone: '+91 98450 11223',
      email: 'suresh@apexmfg.in',
      address: 'Peenya Industrial Area, Bengaluru',
      notes: 'Annual supply contract renewal due this month.',
      created_by: adminId,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'cust-2',
      customer_code: 'CUST-0002',
      name: 'GreenLine Logistics',
      company_name: 'GreenLine Logistics LLP',
      contact_person: 'Priya Verma',
      phone: '+91 99001 44556',
      email: 'priya@greenlinelogistics.in',
      address: 'Electronic City Phase 1, Bengaluru',
      notes: 'Interested in Q4 bulk quotation.',
      created_by: adminId,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const tasks: Task[] = [
    {
      id: 'task-1',
      task_code: 'TSK-0001',
      title: 'Follow up on Apex Manufacturing quotation #Q-412',
      category_id: 'cat-3',
      customer_id: 'cust-1',
      customer_name_snapshot: 'Apex Manufacturing Pvt Ltd',
      customer_phone_snapshot: '+91 98450 11223',
      customer_email_snapshot: 'suresh@apexmfg.in',
      customer_location_snapshot: 'Peenya Industrial Area, Bengaluru',
      description: 'Confirm revised pricing approval and delivery timeline.',
      instructions: 'Call Suresh Menon and record final confirmation remarks.',
      priority: 'high',
      is_personal: false,
      created_by: adminId,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'task-2',
      task_code: 'TSK-0002',
      title: 'GreenLine Logistics product demonstration',
      category_id: 'cat-7',
      customer_id: 'cust-2',
      customer_name_snapshot: 'GreenLine Logistics',
      customer_phone_snapshot: '+91 99001 44556',
      customer_email_snapshot: 'priya@greenlinelogistics.in',
      customer_location_snapshot: 'Electronic City Phase 1, Bengaluru',
      description: 'On-site product demo and requirement gathering.',
      instructions: 'Carry product brochure and sample kit.',
      priority: 'urgent',
      is_personal: false,
      created_by: adminId,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const assignments: TaskAssignment[] = [
    {
      id: 'asg-1',
      task_id: 'task-1',
      employee_id: staff1Id,
      assigned_by: adminId,
      assigned_at: nowIso,
      original_due_at: twoHoursAgo,
      due_at: twoHoursAgo,
      status: 'overdue',
      estimated_duration_minutes: 30,
      reminder_interval_minutes: 90,
      completion_outcome: null,
      completion_remarks: null,
      completed_at: null,
      completed_by: null,
      cancelled_at: null,
      updated_at: nowIso,
      version: 1,
    },
    {
      id: 'asg-2',
      task_id: 'task-2',
      employee_id: staff1Id,
      assigned_by: adminId,
      assigned_at: nowIso,
      original_due_at: inTwoHours,
      due_at: inTwoHours,
      status: 'scheduled',
      estimated_duration_minutes: 60,
      reminder_interval_minutes: 90,
      completion_outcome: null,
      completion_remarks: null,
      completed_at: null,
      completed_by: null,
      cancelled_at: null,
      updated_at: nowIso,
      version: 1,
    },
    {
      id: 'asg-3',
      task_id: 'task-2',
      employee_id: staff2Id,
      assigned_by: adminId,
      assigned_at: nowIso,
      original_due_at: inTwoHours,
      due_at: inTwoHours,
      status: 'scheduled',
      estimated_duration_minutes: 60,
      reminder_interval_minutes: 90,
      completion_outcome: null,
      completion_remarks: null,
      completed_at: null,
      completed_by: null,
      cancelled_at: null,
      updated_at: nowIso,
      version: 1,
    },
  ];

  const reminders: ReminderQueueItem[] = assignments.map((a) => ({
    id: `rem-${a.id}`,
    assignment_id: a.id,
    next_reminder_at: nextWorkingOpeningIst(new Date(a.due_at)).toISOString(),
    last_reminder_at: null,
    reminder_count: 0,
    status: 'active',
    retry_count: 0,
  }));

  const notifications: AppNotification[] = [
    {
      id: 'notif-1',
      employee_id: staff1Id,
      assignment_id: 'asg-1',
      type: 'task_overdue',
      title: 'Overdue: Follow up on Apex Manufacturing quotation #Q-412',
      body: 'This task is overdue. Please complete it with remarks.',
      deep_link: '/tasks?assignment=asg-1',
      is_read: false,
      read_at: null,
      created_at: nowIso,
    },
    {
      id: 'notif-2',
      employee_id: staff2Id,
      assignment_id: 'asg-3',
      type: 'task_assigned',
      title: 'New Task Assigned: GreenLine Logistics product demonstration',
      body: 'Assigned by Rajesh Kumar.',
      deep_link: '/tasks?assignment=asg-3',
      is_read: false,
      read_at: null,
      created_at: nowIso,
    },
  ];

  return {
    profiles,
    passwords: {
      [adminId]: 'Admin@1234',
      [staff1Id]: 'Staff@1234',
      [staff2Id]: 'Staff@1234',
    },
    customers,
    categories: DEFAULT_CATEGORIES,
    tasks,
    assignments,
    reminders,
    notifications,
    rescheduleRequests: [],
    workingHours: DEFAULT_WORKING_HOURS,
    holidays: [],
    settings: {
      id: 1,
      company_name: 'TechVue',
      app_name: 'TechVue Sales',
      timezone: 'Asia/Kolkata',
      date_format: 'DD/MM/YYYY',
      time_format: '12h',
      default_reminder_interval_minutes: 90,
      routine_reminders_enabled: true,
      auto_carry_forward: true,
      require_reschedule_approval: true,
      require_completion_remarks: true,
      allow_staff_rescheduling: true,
      morning_summary_enabled: false,
      morning_summary_time: '09:30:00',
      closing_summary_enabled: false,
      closing_summary_time: '18:15:00',
      overdue_escalation_enabled: false,
      generic_push_content: false,
    },
    activityLogs: [
      {
        id: 'log-1',
        actor_id: adminId,
        action: 'task_assigned',
        entity_type: 'task',
        entity_id: 'task-2',
        metadata: { assignment_count: 2 },
        created_at: nowIso,
      },
    ],
    schedulerHealth: {
      id: 1,
      last_run_at: nowIso,
      last_success_at: nowIso,
      jobs_claimed: 0,
      jobs_processed: 0,
      jobs_failed: 0,
      last_error: null,
    },
  };
}

function loadLocalDb(): LocalDbState {
  const raw = localStorage.getItem(LOCAL_DB_KEY);
  if (!raw) {
    const init = createInitialLocalDb();
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(init));
    return init;
  }
  return JSON.parse(raw) as LocalDbState;
}

function saveLocalDb(db: LocalDbState): void {
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
}

function uuid(): string {
  return crypto.randomUUID();
}

async function extractFunctionError(error: unknown, data: unknown): Promise<string> {
  if (data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string') {
    return (data as { error: string }).error;
  }
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const parsed = await ctx.json();
        if (parsed && typeof parsed.error === 'string') return parsed.error;
      } catch {
        // ignore JSON parse failure
      }
    }
  }
  return error instanceof Error ? error.message : 'Request failed';
}

export const dataService = {
  // ---------------- AUTH (LOCAL PREVIEW ONLY) ----------------
  localAuthenticate(email: string, password: string): Profile | null {
    const db = loadLocalDb();
    const prof = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
    if (!prof || !prof.is_active) return null;
    if (db.passwords[prof.id] !== password) return null;
    prof.last_login_at = new Date().toISOString();
    saveLocalDb(db);
    return prof;
  },

  localGetProfile(userId: string): Profile | null {
    const db = loadLocalDb();
    return db.profiles.find((p) => p.id === userId) ?? null;
  },

  async changeOwnPassword(userId: string, newPassword: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      const { error: profErr } = await supabase
        .from('profiles')
        .update({ must_change_password: false })
        .eq('id', userId);
      if (profErr) throw profErr;
      return;
    }
    const db = loadLocalDb();
    db.passwords[userId] = newPassword;
    const p = db.profiles.find((x) => x.id === userId);
    if (p) p.must_change_password = false;
    saveLocalDb(db);
  },

  // ---------------- EMPLOYEES ----------------
  async listProfiles(): Promise<Profile[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('profiles').select('*').order('employee_id');
      if (error) throw error;
      return (data ?? []) as Profile[];
    }
    return loadLocalDb().profiles;
  },

  async createEmployee(payload: {
    full_name: string;
    email: string;
    password: string;
    phone?: string;
    department: string;
    designation: string;
    role: UserRole;
  }): Promise<Profile> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.functions.invoke('create-employee', { body: payload });
      if (error || data?.error) throw new Error(await extractFunctionError(error, data));
      return data.profile as Profile;
    }
    const db = loadLocalDb();
    const emailLower = payload.email.trim().toLowerCase();
    if (db.profiles.some((p) => p.email.toLowerCase() === emailLower)) {
      throw new Error('An employee with this email already exists');
    }
    const nextNum = db.profiles.length + 1;
    const empId = `TV${String(nextNum).padStart(3, '0')}`;
    const id = uuid();
    const nowIso = new Date().toISOString();
    const prof: Profile = {
      id,
      employee_id: empId,
      full_name: payload.full_name.trim(),
      email: emailLower,
      phone: payload.phone?.trim() || null,
      department: payload.department.trim() || 'Sales',
      designation: payload.designation.trim() || 'Sales Executive',
      avatar_url: null,
      role: payload.role,
      is_active: true,
      must_change_password: true,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: null,
    };
    db.profiles.push(prof);
    db.passwords[id] = payload.password;
    db.activityLogs.unshift({
      id: uuid(),
      actor_id: db.profiles[0]?.id ?? null,
      action: 'employee_created',
      entity_type: 'profile',
      entity_id: id,
      metadata: { employee_id: empId, role: payload.role },
      created_at: nowIso,
    });
    saveLocalDb(db);
    return prof;
  },

  async updateEmployeeProfile(id: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'department' | 'designation' | 'role'>>): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('profiles').update(patch).eq('id', id);
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const p = db.profiles.find((x) => x.id === id);
    if (!p) throw new Error('Employee not found');
    Object.assign(p, patch, { updated_at: new Date().toISOString() });
    saveLocalDb(db);
  },

  async resetEmployeePassword(employeeId: string, newPassword: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.functions.invoke('reset-employee-password', {
        body: { employee_id: employeeId, new_password: newPassword },
      });
      if (error || data?.error) throw new Error(await extractFunctionError(error, data));
      return;
    }
    const db = loadLocalDb();
    db.passwords[employeeId] = newPassword;
    const p = db.profiles.find((x) => x.id === employeeId);
    if (p) p.must_change_password = true;
    saveLocalDb(db);
  },

  async setEmployeeStatus(employeeId: string, isActive: boolean): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.functions.invoke('manage-employee-status', {
        body: { employee_id: employeeId, is_active: isActive },
      });
      if (error || data?.error) throw new Error(await extractFunctionError(error, data));
      return;
    }
    const db = loadLocalDb();
    const p = db.profiles.find((x) => x.id === employeeId);
    if (!p) throw new Error('Employee not found');
    p.is_active = isActive;
    if (!isActive) {
      const empAssignIds = new Set(db.assignments.filter((a) => a.employee_id === employeeId).map((a) => a.id));
      db.reminders.forEach((r) => {
        if (empAssignIds.has(r.assignment_id) && r.status === 'active') r.status = 'paused';
      });
    }
    saveLocalDb(db);
  },

  // ---------------- CATEGORIES & CUSTOMERS ----------------
  async listCategories(): Promise<TaskCategory[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('task_categories').select('*').order('sort_order');
      if (error) throw error;
      return (data ?? []) as TaskCategory[];
    }
    return loadLocalDb().categories;
  },

  async listCustomers(): Promise<Customer[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('customers').select('*').order('name');
      if (error) throw error;
      return (data ?? []) as Customer[];
    }
    return loadLocalDb().customers;
  },

  async createCustomer(payload: Omit<Customer, 'id' | 'customer_code' | 'created_at' | 'updated_at'>): Promise<Customer> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('customers').insert(payload).select().single();
      if (error) throw error;
      return data as Customer;
    }
    const db = loadLocalDb();
    const nowIso = new Date().toISOString();
    const cust: Customer = {
      ...payload,
      id: uuid(),
      customer_code: `CUST-${String(db.customers.length + 1).padStart(4, '0')}`,
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.customers.push(cust);
    saveLocalDb(db);
    return cust;
  },

  // ---------------- TASKS & ASSIGNMENTS ----------------
  async listAssignments(viewer: Profile): Promise<TaskAssignment[]> {
    if (isSupabaseConfigured && supabase) {
      let q = supabase
        .from('task_assignments')
        .select('*, task:tasks(*), employee:profiles!task_assignments_employee_id_fkey(*)')
        .order('due_at', { ascending: true });
      if (viewer.role !== 'ADMIN') {
        q = q.eq('employee_id', viewer.id);
      }
      const { data, error } = await q;
      if (error) throw error;
      const cats = await this.listCategories();
      const catMap = new Map(cats.map((c) => [c.id, c]));
      return ((data ?? []) as TaskAssignment[]).map((a) => ({
        ...a,
        category: a.task ? catMap.get(a.task.category_id) : undefined,
      }));
    }
    const db = loadLocalDb();
    const taskMap = new Map(db.tasks.map((t) => [t.id, t]));
    const profMap = new Map(db.profiles.map((p) => [p.id, p]));
    const catMap = new Map(db.categories.map((c) => [c.id, c]));
    return db.assignments
      .filter((a) => viewer.role === 'ADMIN' || a.employee_id === viewer.id)
      .map((a) => {
        const task = taskMap.get(a.task_id);
        return {
          ...a,
          task,
          employee: profMap.get(a.employee_id),
          category: task ? catMap.get(task.category_id) : undefined,
        };
      })
      .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());
  },

  async createTaskWithAssignments(
    actor: Profile,
    payload: {
      title: string;
      category_id: string;
      customer_id: string | null;
      customer_name: string | null;
      customer_phone: string | null;
      customer_email: string | null;
      customer_location: string | null;
      description: string | null;
      instructions: string | null;
      priority: TaskPriority;
      due_at: string;
      estimated_duration_minutes: number | null;
      reminder_interval_minutes: number;
      employee_ids: string[];
      is_personal: boolean;
    },
  ): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('create_task_with_assignments', {
        p_title: payload.title,
        p_category_id: payload.category_id,
        p_customer_id: payload.customer_id,
        p_customer_name: payload.customer_name,
        p_customer_phone: payload.customer_phone,
        p_customer_email: payload.customer_email,
        p_customer_location: payload.customer_location,
        p_description: payload.description,
        p_instructions: payload.instructions,
        p_priority: payload.priority,
        p_due_at: payload.due_at,
        p_estimated_duration_minutes: payload.estimated_duration_minutes,
        p_reminder_interval_minutes: payload.reminder_interval_minutes,
        p_employee_ids: payload.employee_ids,
        p_is_personal: payload.is_personal,
      });
      if (error) throw error;
      return;
    }

    const db = loadLocalDb();
    const now = new Date();
    const nowIso = now.toISOString();
    const targetIds = payload.is_personal ? [actor.id] : payload.employee_ids;
    if (targetIds.length === 0) throw new Error('Select at least one active employee');

    const taskId = uuid();
    const task: Task = {
      id: taskId,
      task_code: `TSK-${String(db.tasks.length + 1).padStart(4, '0')}`,
      title: payload.title.trim(),
      category_id: payload.category_id,
      customer_id: payload.customer_id,
      customer_name_snapshot: payload.customer_name,
      customer_phone_snapshot: payload.customer_phone,
      customer_email_snapshot: payload.customer_email,
      customer_location_snapshot: payload.customer_location,
      description: payload.description,
      instructions: payload.instructions,
      priority: payload.priority,
      is_personal: payload.is_personal,
      created_by: actor.id,
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.tasks.push(task);

    const firstRem = nextWorkingOpeningIst(new Date(payload.due_at), db.workingHours, db.holidays).toISOString();
    for (const empId of targetIds) {
      const asgId = uuid();
      const dueMs = new Date(payload.due_at).getTime();
      db.assignments.push({
        id: asgId,
        task_id: taskId,
        employee_id: empId,
        assigned_by: actor.id,
        assigned_at: nowIso,
        original_due_at: payload.due_at,
        due_at: payload.due_at,
        status: dueMs <= now.getTime() ? 'pending' : 'scheduled',
        estimated_duration_minutes: payload.estimated_duration_minutes,
        reminder_interval_minutes: payload.reminder_interval_minutes || 90,
        completion_outcome: null,
        completion_remarks: null,
        completed_at: null,
        completed_by: null,
        cancelled_at: null,
        updated_at: nowIso,
        version: 1,
      });
      db.reminders.push({
        id: uuid(),
        assignment_id: asgId,
        next_reminder_at: firstRem,
        last_reminder_at: null,
        reminder_count: 0,
        status: 'active',
        retry_count: 0,
      });
      if (empId !== actor.id) {
        db.notifications.unshift({
          id: uuid(),
          employee_id: empId,
          assignment_id: asgId,
          type: 'task_assigned',
          title: `New Task Assigned: ${task.title}`,
          body: `Assigned by ${actor.full_name}`,
          deep_link: `/tasks?assignment=${asgId}`,
          is_read: false,
          read_at: null,
          created_at: nowIso,
        });
      }
    }

    db.activityLogs.unshift({
      id: uuid(),
      actor_id: actor.id,
      action: payload.is_personal ? 'personal_task_created' : 'task_assigned',
      entity_type: 'task',
      entity_id: taskId,
      metadata: { assignment_count: targetIds.length },
      created_at: nowIso,
    });
    saveLocalDb(db);
  },

  async completeAssignment(actor: Profile, assignmentId: string, outcome: string, remarks: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('complete_assignment', {
        p_assignment_id: assignmentId,
        p_outcome: outcome,
        p_remarks: remarks,
      });
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const asg = db.assignments.find((a) => a.id === assignmentId);
    if (!asg) throw new Error('Assignment not found');
    const nowIso = new Date().toISOString();
    asg.status = 'completed';
    asg.completion_outcome = outcome.trim();
    asg.completion_remarks = remarks.trim();
    asg.completed_at = nowIso;
    asg.completed_by = actor.id;
    asg.version += 1;
    asg.updated_at = nowIso;

    const rem = db.reminders.find((r) => r.assignment_id === assignmentId);
    if (rem) rem.status = 'completed';

    const task = db.tasks.find((t) => t.id === asg.task_id);
    for (const admin of db.profiles.filter((p) => p.role === 'ADMIN' && p.is_active && p.id !== actor.id)) {
      db.notifications.unshift({
        id: uuid(),
        employee_id: admin.id,
        assignment_id: assignmentId,
        type: 'task_completed',
        title: `Task Completed: ${task?.title ?? 'Task'}`,
        body: `${actor.full_name} completed (${outcome})`,
        deep_link: `/tasks?assignment=${assignmentId}`,
        is_read: false,
        read_at: null,
        created_at: nowIso,
      });
    }

    db.activityLogs.unshift({
      id: uuid(),
      actor_id: actor.id,
      action: 'assignment_completed',
      entity_type: 'task_assignment',
      entity_id: assignmentId,
      metadata: { outcome, remarks },
      created_at: nowIso,
    });
    saveLocalDb(db);
  },

  async rescheduleAssignment(actor: Profile, assignmentId: string, newDueAt: string, reason: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('reschedule_assignment', {
        p_assignment_id: assignmentId,
        p_new_due_at: newDueAt,
        p_reason: reason,
      });
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const asg = db.assignments.find((a) => a.id === assignmentId);
    if (!asg) throw new Error('Assignment not found');
    const prev = asg.due_at;
    asg.due_at = newDueAt;
    asg.status = new Date(newDueAt).getTime() <= Date.now() ? 'pending' : 'scheduled';
    asg.version += 1;
    asg.updated_at = new Date().toISOString();

    const rem = db.reminders.find((r) => r.assignment_id === assignmentId);
    if (rem) {
      rem.status = 'active';
      rem.next_reminder_at = nextWorkingOpeningIst(new Date(newDueAt), db.workingHours, db.holidays).toISOString();
    }
    db.activityLogs.unshift({
      id: uuid(),
      actor_id: actor.id,
      action: 'assignment_rescheduled',
      entity_type: 'task_assignment',
      entity_id: assignmentId,
      metadata: { previous_due_at: prev, new_due_at: newDueAt, reason },
      created_at: new Date().toISOString(),
    });
    saveLocalDb(db);
  },

  async requestReschedule(actor: Profile, assignmentId: string, requestedDueAt: string, reason: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('request_reschedule', {
        p_assignment_id: assignmentId,
        p_requested_due_at: requestedDueAt,
        p_reason: reason,
      });
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const asg = db.assignments.find((a) => a.id === assignmentId);
    if (!asg) throw new Error('Assignment not found');
    const nowIso = new Date().toISOString();
    db.rescheduleRequests.unshift({
      id: uuid(),
      assignment_id: assignmentId,
      requested_by: actor.id,
      previous_due_at: asg.due_at,
      requested_due_at: requestedDueAt,
      reason,
      status: 'pending',
      reviewed_by: null,
      review_note: null,
      reviewed_at: null,
      created_at: nowIso,
    });
    for (const admin of db.profiles.filter((p) => p.role === 'ADMIN' && p.is_active)) {
      db.notifications.unshift({
        id: uuid(),
        employee_id: admin.id,
        assignment_id: assignmentId,
        type: 'reschedule_requested',
        title: 'Reschedule Request',
        body: `${actor.full_name}: ${reason}`,
        deep_link: '/tasks',
        is_read: false,
        read_at: null,
        created_at: nowIso,
      });
    }
    saveLocalDb(db);
  },

  async listRescheduleRequests(): Promise<RescheduleRequest[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('reschedule_requests').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as RescheduleRequest[];
    }
    return loadLocalDb().rescheduleRequests;
  },

  async reviewRescheduleRequest(actor: Profile, requestId: string, decision: 'approved' | 'rejected', note?: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('review_reschedule_request', {
        p_request_id: requestId,
        p_decision: decision,
        p_note: note ?? null,
      });
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const req = db.rescheduleRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Request not found');
    req.status = decision;
    req.reviewed_by = actor.id;
    req.review_note = note ?? null;
    req.reviewed_at = new Date().toISOString();
    if (decision === 'approved') {
      const asg = db.assignments.find((a) => a.id === req.assignment_id);
      if (asg) {
        asg.due_at = req.requested_due_at;
        asg.status = new Date(req.requested_due_at).getTime() <= Date.now() ? 'pending' : 'scheduled';
        const rem = db.reminders.find((r) => r.assignment_id === asg.id);
        if (rem) {
          rem.status = 'active';
          rem.next_reminder_at = nextWorkingOpeningIst(new Date(req.requested_due_at), db.workingHours, db.holidays).toISOString();
        }
      }
    }
    saveLocalDb(db);
  },

  async cancelAssignment(assignmentId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('cancel_assignment', { p_assignment_id: assignmentId });
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const asg = db.assignments.find((a) => a.id === assignmentId);
    if (asg) {
      asg.status = 'cancelled';
      asg.cancelled_at = new Date().toISOString();
    }
    const rem = db.reminders.find((r) => r.assignment_id === assignmentId);
    if (rem) rem.status = 'cancelled';
    saveLocalDb(db);
  },

  async reopenAssignment(assignmentId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('reopen_assignment', { p_assignment_id: assignmentId });
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const asg = db.assignments.find((a) => a.id === assignmentId);
    if (asg) {
      asg.status = new Date(asg.due_at).getTime() <= Date.now() ? 'pending' : 'scheduled';
      asg.completed_at = null;
      asg.completed_by = null;
      asg.completion_outcome = null;
      asg.completion_remarks = null;
      const rem = db.reminders.find((r) => r.assignment_id === assignmentId);
      if (rem) {
        rem.status = 'active';
        rem.next_reminder_at = nextWorkingOpeningIst(new Date(Math.max(Date.now(), new Date(asg.due_at).getTime())), db.workingHours, db.holidays).toISOString();
      }
    }
    saveLocalDb(db);
  },

  // ---------------- NOTIFICATIONS & REMINDERS ----------------
  async listNotifications(userId: string): Promise<AppNotification[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('employee_id', userId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as AppNotification[];
    }
    return loadLocalDb().notifications.filter((n) => n.employee_id === userId);
  },

  async markNotificationRead(notificationId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', notificationId);
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const n = db.notifications.find((x) => x.id === notificationId);
    if (n) {
      n.is_read = true;
      n.read_at = new Date().toISOString();
    }
    saveLocalDb(db);
  },

  async markAllNotificationsRead(userId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('employee_id', userId)
        .eq('is_read', false);
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const nowIso = new Date().toISOString();
    db.notifications.forEach((n) => {
      if (n.employee_id === userId && !n.is_read) {
        n.is_read = true;
        n.read_at = nowIso;
      }
    });
    saveLocalDb(db);
  },

  async sendTestNotification(userId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.functions.invoke('test-notification');
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    db.notifications.unshift({
      id: uuid(),
      employee_id: userId,
      assignment_id: null,
      type: 'announcement',
      title: 'TechVue Sales Test Notification',
      body: 'In-app and Browser Notification channel verified.',
      deep_link: '/notifications',
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    });
    saveLocalDb(db);
  },

  async listRemindersForEmployee(userId: string): Promise<ReminderQueueItem[]> {
    if (isSupabaseConfigured) return [];
    const db = loadLocalDb();
    const myAsg = new Set(db.assignments.filter((a) => a.employee_id === userId).map((a) => a.id));
    return db.reminders.filter((r) => myAsg.has(r.assignment_id) && r.status === 'active');
  },

  // ---------------- SETTINGS, WORKING HOURS, HOLIDAYS, HEALTH ----------------
  async getSettings(): Promise<CompanySettings> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('settings').select('*').eq('id', 1).single();
      if (error) throw error;
      return data as CompanySettings;
    }
    return loadLocalDb().settings;
  },

  async updateSettings(patch: Partial<CompanySettings>): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('settings').update(patch).eq('id', 1);
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    Object.assign(db.settings, patch);
    saveLocalDb(db);
  },

  async getWorkingHours(): Promise<WorkingHourRule[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('working_hours').select('*').order('day_of_week');
      if (error) throw error;
      return (data ?? []) as WorkingHourRule[];
    }
    return loadLocalDb().workingHours;
  },

  async updateWorkingHour(rule: WorkingHourRule): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('working_hours').upsert(rule);
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    const idx = db.workingHours.findIndex((w) => w.day_of_week === rule.day_of_week);
    if (idx >= 0) db.workingHours[idx] = rule;
    saveLocalDb(db);
  },

  async listHolidays(): Promise<HolidayRule[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('holidays').select('*').order('holiday_date');
      if (error) throw error;
      return (data ?? []) as HolidayRule[];
    }
    return loadLocalDb().holidays;
  },

  async addHoliday(holiday: Omit<HolidayRule, 'id'>): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('holidays').insert(holiday);
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    db.holidays.push({ ...holiday, id: uuid() });
    saveLocalDb(db);
  },

  async removeHoliday(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('holidays').delete().eq('id', id);
      if (error) throw error;
      return;
    }
    const db = loadLocalDb();
    db.holidays = db.holidays.filter((h) => h.id !== id);
    saveLocalDb(db);
  },

  async getSchedulerHealth(): Promise<SchedulerHealth> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('scheduler_health').select('*').eq('id', 1).single();
      if (error) throw error;
      return data as SchedulerHealth;
    }
    return loadLocalDb().schedulerHealth;
  },

  async listActivityLogs(): Promise<ActivityLog[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as ActivityLog[];
    }
    return loadLocalDb().activityLogs;
  },

  // Local preview helper to simulate a 90-minute reminder tick for demonstration/testing
  localSimulateReminderTick(): number {
    const db = loadLocalDb();
    const now = new Date();
    let fired = 0;
    for (const rem of db.reminders) {
      if (rem.status !== 'active') continue;
      const asg = db.assignments.find((a) => a.id === rem.assignment_id);
      if (!asg || asg.status === 'completed' || asg.status === 'cancelled') continue;
      const emp = db.profiles.find((p) => p.id === asg.employee_id);
      if (!emp || !emp.is_active) continue;
      const task = db.tasks.find((t) => t.id === asg.task_id);
      rem.reminder_count += 1;
      rem.last_reminder_at = now.toISOString();
      rem.next_reminder_at = computeNextReminderUtc(now, asg.reminder_interval_minutes, db.workingHours, db.holidays).toISOString();
      db.notifications.unshift({
        id: uuid(),
        employee_id: emp.id,
        assignment_id: asg.id,
        type: 'task_pending',
        title: `Reminder #${rem.reminder_count}: ${task?.title ?? 'Task'}`,
        body: 'Scheduled 90-minute reminder. Please complete with remarks.',
        deep_link: `/tasks?assignment=${asg.id}`,
        is_read: false,
        read_at: null,
        created_at: now.toISOString(),
      });
      fired++;
    }
    db.schedulerHealth.last_run_at = now.toISOString();
    db.schedulerHealth.last_success_at = now.toISOString();
    db.schedulerHealth.jobs_processed += fired;
    saveLocalDb(db);
    return fired;
  },
};
