import type { AssignmentStatus, TaskPriority } from '@/types/domain';

const STATUS_STYLES: Record<AssignmentStatus, string> = {
  scheduled: 'bg-blue-50 text-blue-800 border-blue-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  overdue: 'bg-rose-50 text-rose-800 border-rose-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  normal: 'bg-slate-100 text-slate-700 border-slate-200',
  high: 'bg-amber-50 text-amber-800 border-amber-200',
  urgent: 'bg-rose-100 text-rose-900 border-rose-300 font-semibold',
};

export function StatusBadge({ status }: { status: AssignmentStatus }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${STATUS_STYLES[status]}`}>
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border capitalize ${PRIORITY_STYLES[priority]}`}>
      {priority}
    </span>
  );
}
