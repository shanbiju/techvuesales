import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import {
  deriveDisplayStatus,
  formatIstDateKey,
  formatIstTime,
  toIstParts,
} from '@/utils/workingHours';
import { CreateTaskModal } from '@/components/CreateTaskModal';
import { StatusBadge } from '@/components/StatusBadge';
import type { TaskAssignment } from '@/types/domain';

type CalendarView = 'month' | 'week' | 'day' | 'agenda';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'ADMIN';

  const todayKey = toIstParts(new Date()).dateKey;
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [view, setView] = useState<CalendarView>('month');
  const [empFilter, setEmpFilter] = useState('all');
  const [createDateKey, setCreateDateKey] = useState<string | null>(null);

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

  const { data: holidays = [] } = useQuery({
    queryKey: ['holidays'],
    queryFn: () => dataService.listHolidays(),
  });

  const { data: workingHours = [] } = useQuery({
    queryKey: ['workingHours'],
    queryFn: () => dataService.getWorkingHours(),
  });

  const filteredAssignments = useMemo(() => {
    return assignments
      .filter((a) => !isAdmin || empFilter === 'all' || a.employee_id === empFilter)
      .map((a) => ({ ...a, displayStatus: deriveDisplayStatus(a.status, a.due_at) }));
  }, [assignments, isAdmin, empFilter]);

  const byDate = useMemo(() => {
    const map = new Map<string, (TaskAssignment & { displayStatus: TaskAssignment['status'] })[]>();
    for (const a of filteredAssignments) {
      const k = formatIstDateKey(a.due_at);
      const list = map.get(k) ?? [];
      list.push(a);
      map.set(k, list);
    }
    return map;
  }, [filteredAssignments]);

  const [year, month, day] = selectedDateKey.split('-').map(Number);

  const shiftDate = (deltaDays: number) => {
    const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
    setSelectedDateKey(d.toISOString().slice(0, 10));
  };

  const monthGrid = useMemo(() => {
    const first = new Date(Date.UTC(year, month - 1, 1));
    const startDow = first.getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const cells: { dateKey: string; dayNum: number; inMonth: boolean }[] = [];
    for (let i = 0; i < startDow; i++) {
      const d = new Date(Date.UTC(year, month - 1, 1 - (startDow - i)));
      cells.push({ dateKey: d.toISOString().slice(0, 10), dayNum: d.getUTCDate(), inMonth: false });
    }
    for (let dNum = 1; dNum <= daysInMonth; dNum++) {
      const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
      cells.push({ dateKey, dayNum: dNum, inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const last = new Date(cells[cells.length - 1].dateKey + 'T00:00:00Z');
      last.setUTCDate(last.getUTCDate() + 1);
      cells.push({ dateKey: last.toISOString().slice(0, 10), dayNum: last.getUTCDate(), inMonth: false });
    }
    return cells;
  }, [year, month]);

  const weekDays = useMemo(() => {
    const cur = new Date(Date.UTC(year, month - 1, day));
    const dow = cur.getUTCDay();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.UTC(year, month - 1, day - dow + i));
      return d.toISOString().slice(0, 10);
    });
  }, [year, month, day]);

  const selectedDayTasks = byDate.get(selectedDateKey) ?? [];
  const selectedHoliday = holidays.find((h) => h.holiday_date === selectedDateKey);

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftDate(view === 'month' ? -30 : view === 'week' ? -7 : -1)}
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
            aria-label="Previous"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDateKey(todayKey)}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftDate(view === 'month' ? 30 : view === 'week' ? 7 : 1)}
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
            aria-label="Next"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <h1 className="text-base sm:text-lg font-bold text-[#040A2B] ml-2">
            {new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(Date.UTC(year, month - 1, 1)))}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <select
              value={empFilter}
              onChange={(e) => setEmpFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white outline-none"
            >
              <option value="all">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.employee_id} · {e.full_name}</option>
              ))}
            </select>
          )}

          <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 text-xs">
            {(['month', 'week', 'day', 'agenda'] as CalendarView[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-2.5 py-1 rounded-lg capitalize font-medium cursor-pointer ${
                  view === v ? 'bg-[#040A2B] text-white' : 'text-slate-600'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCreateDateKey(selectedDateKey)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl tv-btn-emerald text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Month View */}
      {view === 'month' && (
        <div className="tv-card overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-2 text-center text-[11px] font-bold text-slate-500 uppercase">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {monthGrid.map((cell) => {
              const items = byDate.get(cell.dateKey) ?? [];
              const hol = holidays.find((h) => h.holiday_date === cell.dateKey);
              const dow = new Date(cell.dateKey + 'T00:00:00Z').getUTCDay();
              const wh = workingHours.find((w) => w.day_of_week === dow);
              const isClosed = (wh && !wh.is_working_day) || (hol && !hol.is_exceptional_working_day);
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDateKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  className={`min-h-[72px] sm:min-h-[92px] p-1.5 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                    !cell.inMonth ? 'bg-slate-50/70 text-slate-400' : isClosed ? 'bg-slate-50' : 'bg-white'
                  } ${isSelected ? 'ring-2 ring-inset ring-[#0047B3]' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                        isToday ? 'bg-[#009A3E] text-white' : ''
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {hol && <span className="text-[10px] text-rose-600 font-medium truncate max-w-[60px]">{hol.name}</span>}
                  </div>
                  <div className="space-y-0.5 overflow-hidden">
                    {items.slice(0, 2).map((a) => (
                      <div
                        key={a.id}
                        className={`text-[10px] px-1.5 py-0.5 rounded truncate font-medium ${
                          a.displayStatus === 'completed'
                            ? 'bg-emerald-100 text-emerald-900'
                            : a.displayStatus === 'overdue'
                              ? 'bg-rose-100 text-rose-900'
                              : 'bg-blue-100 text-blue-900'
                        }`}
                      >
                        {formatIstTime(a.due_at)} {a.task?.title}
                      </div>
                    ))}
                    {items.length > 2 && (
                      <div className="text-[10px] text-slate-500 font-medium px-1">+{items.length - 2} more</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Week View */}
      {view === 'week' && (
        <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
          {weekDays.map((dk) => {
            const items = byDate.get(dk) ?? [];
            const isToday = dk === todayKey;
            return (
              <div key={dk} className={`tv-card p-3 space-y-2 ${isToday ? 'border-[#009A3E]' : ''}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#040A2B]">{dk}</span>
                  <button type="button" onClick={() => setCreateDateKey(dk)} className="text-xs text-[#0047B3] hover:underline">
                    + Add
                  </button>
                </div>
                {items.length === 0 ? (
                  <div className="text-xs text-slate-400">No tasks</div>
                ) : (
                  items.map((a) => (
                    <div key={a.id} className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <div className="font-semibold text-[#040A2B] truncate">{a.task?.title}</div>
                      <div className="text-slate-500">{formatIstTime(a.due_at)}</div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Day / Selected Date Panel (also shown below Month) */}
      {(view === 'day' || view === 'month') && (
        <div className="tv-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#040A2B]">
                Schedule for {selectedDateKey} (IST)
              </h2>
              {selectedHoliday && (
                <p className="text-xs text-rose-600 font-medium">Holiday: {selectedHoliday.name}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCreateDateKey(selectedDateKey)}
              className="text-xs font-semibold text-[#0047B3] hover:underline cursor-pointer"
            >
              + Schedule on this date
            </button>
          </div>
          {selectedDayTasks.length === 0 ? (
            <p className="text-xs text-slate-500">No activities scheduled for this date.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {selectedDayTasks.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#0047B3]">{formatIstTime(a.due_at)}</span>
                      <StatusBadge status={a.displayStatus} />
                    </div>
                    <div className="text-sm font-semibold text-[#040A2B] truncate">{a.task?.title}</div>
                    {isAdmin && a.employee && (
                      <div className="text-xs text-slate-500">{a.employee.full_name}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Agenda View */}
      {view === 'agenda' && (
        <div className="tv-card divide-y divide-slate-100">
          {filteredAssignments.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">No upcoming activities.</div>
          ) : (
            filteredAssignments.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">{formatIstDateKey(a.due_at)} · {formatIstTime(a.due_at)}</div>
                  <div className="text-sm font-bold text-[#040A2B]">{a.task?.title}</div>
                  {a.task?.customer_name_snapshot && (
                    <div className="text-xs text-slate-500">Customer: {a.task.customer_name_snapshot}</div>
                  )}
                </div>
                <StatusBadge status={a.displayStatus} />
              </div>
            ))
          )}
        </div>
      )}

      {createDateKey && (
        <CreateTaskModal defaultDateKey={createDateKey} onClose={() => setCreateDateKey(null)} />
      )}
    </div>
  );
}
