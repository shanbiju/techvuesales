import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import {
  deriveDisplayStatus,
  formatIstDateKey,
  formatIstDateTime,
  isWorkingTimeIst,
  toIstParts,
} from '@/utils/workingHours';
import { PriorityBadge, StatusBadge } from '@/components/StatusBadge';
import { CreateTaskModal } from '@/components/CreateTaskModal';
import { CompleteTaskModal } from '@/components/CompleteTaskModal';
import type { TaskAssignment } from '@/types/domain';

export function DashboardPage() {
  const { profile, isLocalPreview } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = profile?.role === 'ADMIN';

  const [createOpen, setCreateOpen] = useState(false);
  const [completing, setCompleting] = useState<TaskAssignment | null>(null);
  const [empFilter, setEmpFilter] = useState('all');

  const { data: assignments = [] } = useQuery({
    queryKey: ['assignments', profile?.id],
    queryFn: () => (profile ? dataService.listAssignments(profile) : Promise.resolve([])),
    enabled: Boolean(profile),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: () => dataService.listProfiles(),
    enabled: isAdmin,
  });

  const { data: rescheduleReqs = [] } = useQuery({
    queryKey: ['rescheduleRequests'],
    queryFn: () => dataService.listRescheduleRequests(),
    enabled: isAdmin,
  });

  const { data: health } = useQuery({
    queryKey: ['schedulerHealth'],
    queryFn: () => dataService.getSchedulerHealth(),
    enabled: isAdmin,
  });

  const { data: workingHours = [] } = useQuery({
    queryKey: ['workingHours'],
    queryFn: () => dataService.getWorkingHours(),
  });

  const { data: holidays = [] } = useQuery({
    queryKey: ['holidays'],
    queryFn: () => dataService.listHolidays(),
  });

  const { data: reminders = [] } = useQuery({
    queryKey: ['myReminders', profile?.id],
    queryFn: () => (profile ? dataService.listRemindersForEmployee(profile.id) : Promise.resolve([])),
    enabled: Boolean(profile && !isAdmin),
  });

  const todayKey = toIstParts(new Date()).dateKey;
  const workingNow = isWorkingTimeIst(new Date(), workingHours.length ? workingHours : undefined, holidays);

  const enriched = useMemo(() => {
    const filtered = isAdmin && empFilter !== 'all'
      ? assignments.filter((a) => a.employee_id === empFilter)
      : assignments;
    return filtered.map((a) => ({
      ...a,
      displayStatus: deriveDisplayStatus(a.status, a.due_at),
    }));
  }, [assignments, isAdmin, empFilter]);

  const stats = useMemo(() => {
    const nonCancelled = enriched.filter((a) => a.displayStatus !== 'cancelled');
    const completed = nonCancelled.filter((a) => a.displayStatus === 'completed').length;
    const overdue = nonCancelled.filter((a) => a.displayStatus === 'overdue').length;
    const pending = nonCancelled.filter((a) => a.displayStatus === 'pending').length;
    const scheduled = nonCancelled.filter((a) => a.displayStatus === 'scheduled').length;
    const todayTotal = nonCancelled.filter((a) => formatIstDateKey(a.due_at) === todayKey).length;
    const completionRate = nonCancelled.length > 0 ? Math.round((completed / nonCancelled.length) * 100) : 0;
    return {
      total: nonCancelled.length,
      todayTotal,
      completed,
      pending,
      overdue,
      scheduled,
      completionRate,
    };
  }, [enriched, todayKey]);

  const priorityQueue = useMemo(
    () =>
      enriched
        .filter((a) => a.displayStatus === 'overdue' || a.displayStatus === 'pending' || a.displayStatus === 'scheduled')
        .sort((a, b) => {
          const rank = { overdue: 0, pending: 1, scheduled: 2, completed: 3, cancelled: 4 };
          const diff = rank[a.displayStatus] - rank[b.displayStatus];
          if (diff !== 0) return diff;
          return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
        })
        .slice(0, 6),
    [enriched],
  );

  const teamPerf = useMemo(() => {
    if (!isAdmin) return [];
    return employees
      .filter((e) => e.is_active)
      .map((emp) => {
        const mine = assignments.filter((a) => a.employee_id === emp.id && a.status !== 'cancelled');
        const done = mine.filter((a) => a.status === 'completed').length;
        const overdue = mine.filter((a) => deriveDisplayStatus(a.status, a.due_at) === 'overdue').length;
        const pct = mine.length > 0 ? Math.round((done / mine.length) * 100) : 0;
        return { emp, total: mine.length, done, overdue, pct };
      });
  }, [isAdmin, employees, assignments]);

  const nextReminder = useMemo(() => {
    const sorted = [...reminders].sort((a, b) => new Date(a.next_reminder_at).getTime() - new Date(b.next_reminder_at).getTime());
    return sorted[0] ?? null;
  }, [reminders]);

  const pendingReschedules = rescheduleReqs.filter((r) => r.status === 'pending').length;

  const handleSimulateTick = async () => {
    dataService.localSimulateReminderTick();
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    await queryClient.invalidateQueries({ queryKey: ['schedulerHealth'] });
    await queryClient.invalidateQueries({ queryKey: ['myReminders'] });
  };

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#040A2B]">
            Welcome back, {profile?.full_name.split(' ')[0]}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {new Intl.DateTimeFormat('en-IN', {
              timeZone: 'Asia/Kolkata',
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }).format(new Date())}{' '}
            · {workingNow ? 'Office Open (IST)' : 'Outside Working Hours'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl tv-btn-emerald text-xs sm:text-sm font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isAdmin ? 'Assign Task' : 'Add Personal Task'}</span>
          </button>
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm font-medium text-[#040A2B] hover:bg-slate-50"
          >
            <CalendarDays className="w-4 h-4 text-[#0047B3]" />
            <span>Calendar</span>
          </Link>
          {isLocalPreview && isAdmin && (
            <button
              type="button"
              onClick={() => void handleSimulateTick()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
              title="Simulate a 90-minute reminder engine run in Local Preview Mode"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Run Reminder Tick</span>
            </button>
          )}
        </div>
      </div>

      {/* Admin Filter Bar */}
      {isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-3 tv-card p-3 sm:px-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <Users className="w-4 h-4 text-[#0047B3]" />
            <span>Filter Dashboard by Employee:</span>
          </div>
          <select
            value={empFilter}
            onChange={(e) => setEmpFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white outline-none"
          >
            <option value="all">All Active Employees ({employees.filter((e) => e.is_active).length})</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.employee_id} · {e.full_name}</option>
            ))}
          </select>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="tv-card p-4">
          <div className="text-xs font-medium text-slate-500">Today&apos;s Tasks</div>
          <div className="text-2xl font-bold text-[#040A2B] mt-1">{stats.todayTotal}</div>
          <div className="text-xs text-slate-500 mt-1">{stats.scheduled} upcoming total</div>
        </div>

        <div className="tv-card p-4">
          <div className="text-xs font-medium text-slate-500">Overdue</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{stats.overdue}</div>
          <div className="text-xs text-slate-500 mt-1">{stats.pending} due now</div>
        </div>

        <div className="tv-card p-4">
          <div className="text-xs font-medium text-slate-500">Completed</div>
          <div className="text-2xl font-bold text-[#009A3E] mt-1">{stats.completed}</div>
          <div className="text-xs text-slate-500 mt-1">{stats.completionRate}% completion rate</div>
        </div>

        <div className="tv-card p-4">
          {isAdmin ? (
            <>
              <div className="text-xs font-medium text-slate-500">Active Employees</div>
              <div className="text-2xl font-bold text-[#0047B3] mt-1">
                {employees.filter((e) => e.is_active).length}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {pendingReschedules} reschedule request(s)
              </div>
            </>
          ) : (
            <>
              <div className="text-xs font-medium text-slate-500">Next Reminder</div>
              <div className="text-sm font-bold text-[#0047B3] mt-2">
                {nextReminder ? formatIstDateTime(nextReminder.next_reminder_at) : 'No active reminders'}
              </div>
              <div className="text-xs text-slate-500 mt-1">90-min IST cycle</div>
            </>
          )}
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Priority Action Queue */}
        <div className="lg:col-span-2 tv-card p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#040A2B]">Priority Action Queue</h2>
              <p className="text-xs text-slate-500">Overdue and upcoming activities requiring action</p>
            </div>
            <Link to="/tasks" className="text-xs font-semibold text-[#0047B3] hover:underline inline-flex items-center gap-1">
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {priorityQueue.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              <CheckCircle2 className="w-8 h-8 text-[#009A3E] mx-auto mb-2" />
              All caught up! No pending or overdue tasks.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {priorityQueue.map((item) => (
                <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-slate-400">{item.task?.task_code}</span>
                      <StatusBadge status={item.displayStatus} />
                      {item.task && <PriorityBadge priority={item.task.priority} />}
                    </div>
                    <div className="font-semibold text-sm text-[#040A2B] mt-1 truncate">
                      {item.task?.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {formatIstDateTime(item.due_at)}
                      </span>
                      {item.task?.customer_name_snapshot && (
                        <span>Customer: {item.task.customer_name_snapshot}</span>
                      )}
                      {isAdmin && item.employee && (
                        <span>Assignee: {item.employee.full_name}</span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setCompleting(item)}
                      className="px-3 py-1.5 rounded-lg tv-btn-emerald text-xs font-semibold cursor-pointer"
                    >
                      Complete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Team Performance (Admin) or Quick Info (Staff) */}
        <div className="space-y-4">
          {isAdmin && (
            <div className="tv-card p-4 sm:p-5">
              <h2 className="text-base font-bold text-[#040A2B] mb-3">Team Performance</h2>
              <div className="space-y-3">
                {teamPerf.map(({ emp, total, done, overdue, pct }) => (
                  <div key={emp.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 truncate">{emp.full_name}</span>
                      <span className="text-slate-500 shrink-0">{done}/{total} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-[#009A3E] rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    {overdue > 0 && (
                      <div className="text-[11px] text-rose-600 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{overdue} overdue</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {isAdmin && health && (
            <div className="tv-card p-4 sm:p-5">
              <h2 className="text-sm font-bold text-[#040A2B] mb-2">Reminder Engine Health</h2>
              <div className="text-xs text-slate-600 space-y-1">
                <div>Last run: {health.last_run_at ? formatIstDateTime(health.last_run_at) : 'Never'}</div>
                <div>Jobs processed: <strong className="text-[#040A2B]">{health.jobs_processed}</strong></div>
                <div>Status: <span className="text-[#009A3E] font-semibold">{health.last_error ? 'Attention needed' : 'Healthy'}</span></div>
              </div>
            </div>
          )}

          {!isAdmin && (
            <div className="tv-card p-4 sm:p-5 space-y-3">
              <h2 className="text-base font-bold text-[#040A2B]">Daily Reminder Rules</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Unfinished tasks send reminders every <strong>90 minutes</strong> during company working hours (Mon–Fri 09:30–18:30, Sat 09:30–17:00 IST) and automatically carry forward to the next working morning.
              </p>
              <Link
                to="/notifications"
                className="block w-full text-center py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#040A2B]"
              >
                Open Notification Centre
              </Link>
            </div>
          )}
        </div>
      </div>

      {createOpen && <CreateTaskModal onClose={() => setCreateOpen(false)} />}
      {completing && <CompleteTaskModal assignment={completing} onClose={() => setCompleting(null)} />}
    </div>
  );
}
