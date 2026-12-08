import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import { deriveDisplayStatus, formatIstDateTime } from '@/utils/workingHours';
import { PriorityBadge, StatusBadge } from '@/components/StatusBadge';
import { CreateTaskModal } from '@/components/CreateTaskModal';
import { CompleteTaskModal } from '@/components/CompleteTaskModal';
import { RescheduleModal } from '@/components/RescheduleModal';
import type { TaskAssignment } from '@/types/domain';

export function TasksPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const isAdmin = profile?.role === 'ADMIN';

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [followUpPreset, setFollowUpPreset] = useState<{ customer: string; title: string } | null>(null);
  const [completing, setCompleting] = useState<TaskAssignment | null>(null);
  const [rescheduling, setRescheduling] = useState<TaskAssignment | null>(null);

  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['assignments', profile?.id],
    queryFn: () => (profile ? dataService.listAssignments(profile) : Promise.resolve([])),
    enabled: Boolean(profile),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: () => dataService.listProfiles(),
    enabled: isAdmin,
  });

  const { data: rescheduleRequests = [] } = useQuery({
    queryKey: ['rescheduleRequests'],
    queryFn: () => dataService.listRescheduleRequests(),
    enabled: isAdmin,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments
      .map((a) => ({ ...a, displayStatus: deriveDisplayStatus(a.status, a.due_at) }))
      .filter((a) => {
        if (statusFilter !== 'all' && a.displayStatus !== statusFilter) return false;
        if (priorityFilter !== 'all' && a.task?.priority !== priorityFilter) return false;
        if (isAdmin && employeeFilter !== 'all' && a.employee_id !== employeeFilter) return false;
        if (!q) return true;
        return (
          a.task?.title.toLowerCase().includes(q) ||
          a.task?.task_code.toLowerCase().includes(q) ||
          a.task?.customer_name_snapshot?.toLowerCase().includes(q) ||
          a.employee?.full_name.toLowerCase().includes(q) ||
          a.employee?.employee_id.toLowerCase().includes(q)
        );
      });
  }, [assignments, search, statusFilter, priorityFilter, employeeFilter, isAdmin]);

  const pendingReqs = rescheduleRequests.filter((r) => r.status === 'pending');

  const handleCancel = async (id: string) => {
    await dataService.cancelAssignment(id);
    await queryClient.invalidateQueries({ queryKey: ['assignments'] });
  };

  const handleReopen = async (id: string) => {
    await dataService.reopenAssignment(id);
    await queryClient.invalidateQueries({ queryKey: ['assignments'] });
  };

  const handleReviewReschedule = async (reqId: string, decision: 'approved' | 'rejected') => {
    if (!profile) return;
    await dataService.reviewRescheduleRequest(profile, reqId, decision);
    await queryClient.invalidateQueries({ queryKey: ['rescheduleRequests'] });
    await queryClient.invalidateQueries({ queryKey: ['assignments'] });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#040A2B]">Tasks &amp; Assignments</h1>
          <p className="text-xs text-slate-500">
            {isAdmin ? 'Manage all team and personal task assignments' : 'Your assigned and personal sales activities'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFollowUpPreset(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl tv-btn-emerald text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isAdmin ? 'Create & Assign Task' : 'New Personal Task'}</span>
        </button>
      </div>

      {/* Admin Pending Reschedule Requests */}
      {isAdmin && pendingReqs.length > 0 && (
        <div className="tv-card p-4 border-amber-300 bg-amber-50/50 space-y-2">
          <div className="text-xs font-bold text-amber-900 uppercase tracking-wider">
            Pending Reschedule Requests ({pendingReqs.length})
          </div>
          {pendingReqs.map((req) => (
            <div key={req.id} className="bg-white rounded-xl p-3 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-[#040A2B]">Requested: {formatIstDateTime(req.requested_due_at)}</div>
                <div className="text-slate-600">Reason: {req.reason}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleReviewReschedule(req.id, 'approved')}
                  className="px-3 py-1.5 rounded-lg tv-btn-emerald font-semibold cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => void handleReviewReschedule(req.id, 'rejected')}
                  className="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-800 font-semibold cursor-pointer"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="tv-card p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, ID, customer..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="overdue">Overdue</option>
          <option value="pending">Pending</option>
          <option value="scheduled">Scheduled</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="normal">Normal</option>
        </select>
        {isAdmin && (
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white outline-none"
          >
            <option value="all">All Employees</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.employee_id} · {e.full_name}</option>
            ))}
          </select>
        )}
      </div>

      {/* Task List */}
      {isLoading ? (
        <div className="tv-card p-8 text-center text-sm text-slate-500">Loading tasks...</div>
      ) : filtered.length === 0 ? (
        <div className="tv-card p-8 text-center text-sm text-slate-500">No matching tasks found.</div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div key={item.id} className="tv-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-slate-500">{item.task?.task_code}</span>
                  <StatusBadge status={item.displayStatus} />
                  {item.task && <PriorityBadge priority={item.task.priority} />}
                  {item.category && (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700">
                      {item.category.name}
                    </span>
                  )}
                  {item.task?.is_personal && (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 text-indigo-700">
                      Personal
                    </span>
                  )}
                </div>

                <h3 className="text-sm sm:text-base font-bold text-[#040A2B]">{item.task?.title}</h3>
                {item.task?.description && (
                  <p className="text-xs text-slate-600 line-clamp-2">{item.task.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
                  <span>Due (IST): <strong className="text-slate-700">{formatIstDateTime(item.due_at)}</strong></span>
                  {item.task?.customer_name_snapshot && (
                    <span>Customer: <strong className="text-slate-700">{item.task.customer_name_snapshot}</strong></span>
                  )}
                  {isAdmin && item.employee && (
                    <span>Assignee: <strong className="text-slate-700">{item.employee.employee_id} · {item.employee.full_name}</strong></span>
                  )}
                  <span>Reminder: every {item.reminder_interval_minutes} min</span>
                </div>

                {item.displayStatus === 'completed' && item.completion_remarks && (
                  <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <strong>{item.completion_outcome}:</strong> {item.completion_remarks}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.displayStatus !== 'completed' && item.displayStatus !== 'cancelled' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCompleting(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg tv-btn-emerald text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Complete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRescheduling(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-[#040A2B] cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Reschedule</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleCancel(item.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-xs font-medium text-rose-700 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </>
                )}
                {isAdmin && (item.displayStatus === 'completed' || item.displayStatus === 'cancelled') && (
                  <button
                    type="button"
                    onClick={() => void handleReopen(item.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-[#040A2B] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reopen</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {createOpen && (
        <CreateTaskModal
          onClose={() => setCreateOpen(false)}
          initialCustomerName={followUpPreset?.customer}
          initialTitle={followUpPreset?.title}
        />
      )}
      {completing && (
        <CompleteTaskModal
          assignment={completing}
          onClose={() => setCompleting(null)}
          onCreateFollowUp={(customer, title) => {
            setFollowUpPreset({ customer, title });
            setCreateOpen(true);
          }}
        />
      )}
      {rescheduling && (
        <RescheduleModal assignment={rescheduling} onClose={() => setRescheduling(null)} />
      )}
    </div>
  );
}
