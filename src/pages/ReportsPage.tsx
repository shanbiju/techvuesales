import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import { deriveDisplayStatus, formatIstDateKey, formatIstDateTime, toIstParts } from '@/utils/workingHours';
import { exportToCsv, exportToXlsx } from '@/utils/export';
import { StatusBadge } from '@/components/StatusBadge';

export function ReportsPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'ADMIN';

  const [empFilter, setEmpFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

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

  const filtered = useMemo(() => {
    return assignments
      .map((a) => ({ ...a, displayStatus: deriveDisplayStatus(a.status, a.due_at) }))
      .filter((a) => {
        if (isAdmin && empFilter !== 'all' && a.employee_id !== empFilter) return false;
        if (statusFilter !== 'all' && a.displayStatus !== statusFilter) return false;
        const dk = formatIstDateKey(a.due_at);
        if (fromDate && dk < fromDate) return false;
        if (toDate && dk > toDate) return false;
        return true;
      });
  }, [assignments, isAdmin, empFilter, statusFilter, fromDate, toDate]);

  const summary = useMemo(() => {
    const active = filtered.filter((a) => a.displayStatus !== 'cancelled');
    const completed = active.filter((a) => a.displayStatus === 'completed').length;
    const overdue = active.filter((a) => a.displayStatus === 'overdue').length;
    const pending = active.filter((a) => a.displayStatus === 'pending' || a.displayStatus === 'scheduled').length;
    const rate = active.length > 0 ? Math.round((completed / active.length) * 100) : 0;
    return { total: active.length, completed, overdue, pending, rate };
  }, [filtered]);

  const handleExportCsv = () => {
    const today = toIstParts(new Date()).dateKey;
    const headers = ['Task Code', 'Title', 'Employee', 'Customer', 'Status', 'Priority', 'Due (IST)', 'Outcome', 'Remarks'];
    const rows = filtered.map((a) => [
      a.task?.task_code ?? '',
      a.task?.title ?? '',
      a.employee?.full_name ?? profile?.full_name ?? '',
      a.task?.customer_name_snapshot ?? '',
      a.displayStatus,
      a.task?.priority ?? 'normal',
      formatIstDateTime(a.due_at),
      a.completion_outcome ?? '',
      a.completion_remarks ?? '',
    ]);
    exportToCsv(`TechVue_Sales_Report_${today}.csv`, headers, rows);
  };

  const handleExportXlsx = async () => {
    const today = toIstParts(new Date()).dateKey;
    const headers = ['Task Code', 'Title', 'Employee', 'Customer', 'Status', 'Priority', 'Due (IST)', 'Outcome', 'Remarks'];
    const rows = filtered.map((a) => [
      a.task?.task_code ?? '',
      a.task?.title ?? '',
      a.employee?.full_name ?? profile?.full_name ?? '',
      a.task?.customer_name_snapshot ?? '',
      a.displayStatus,
      a.task?.priority ?? 'normal',
      formatIstDateTime(a.due_at),
      a.completion_outcome ?? '',
      a.completion_remarks ?? '',
    ]);
    await exportToXlsx(
      `TechVue_Sales_Report_${today}.xlsx`,
      'TechVue Sales — Task Assignment Report',
      headers,
      rows,
      [`Date Range: ${fromDate || 'All'} to ${toDate || 'All'}`, `Completion Rate (excl. cancelled): ${summary.rate}%`],
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#040A2B]">Reports &amp; Performance</h1>
          <p className="text-xs text-slate-500">Completion rates exclude cancelled tasks; formula-safe XLSX &amp; CSV export</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportXlsx()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl tv-btn-emerald text-xs font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export XLSX</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-[#040A2B] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="tv-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date (IST)</label>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date (IST)</label>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white">
            <option value="all">All</option>
            <option value="completed">Completed</option>
            <option value="overdue">Overdue</option>
            <option value="pending">Pending</option>
            <option value="scheduled">Scheduled</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        {isAdmin && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Employee</label>
            <select value={empFilter} onChange={(e) => setEmpFilter(e.target.value)} className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white">
              <option value="all">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.employee_id} · {e.full_name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="tv-card p-4">
          <div className="text-xs text-slate-500">Active Assignments</div>
          <div className="text-2xl font-bold text-[#040A2B] mt-1">{summary.total}</div>
        </div>
        <div className="tv-card p-4">
          <div className="text-xs text-slate-500">Completed</div>
          <div className="text-2xl font-bold text-[#009A3E] mt-1">{summary.completed}</div>
        </div>
        <div className="tv-card p-4">
          <div className="text-xs text-slate-500">Overdue</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{summary.overdue}</div>
        </div>
        <div className="tv-card p-4">
          <div className="text-xs text-slate-500">Completion Rate</div>
          <div className="text-2xl font-bold text-[#0047B3] mt-1">{summary.rate}%</div>
        </div>
      </div>

      {/* Table */}
      <div className="tv-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Task</th>
              {isAdmin && <th className="px-4 py-3 font-semibold">Employee</th>}
              <th className="px-4 py-3 font-semibold">Due (IST)</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Outcome / Remarks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((a) => (
              <tr key={a.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#040A2B]">{a.task?.title}</div>
                  <div className="text-slate-400">{a.task?.task_code}</div>
                </td>
                {isAdmin && <td className="px-4 py-3 text-slate-700">{a.employee?.full_name}</td>}
                <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatIstDateTime(a.due_at)}</td>
                <td className="px-4 py-3"><StatusBadge status={a.displayStatus} /></td>
                <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                  {a.completion_outcome ? `${a.completion_outcome}: ${a.completion_remarks}` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
