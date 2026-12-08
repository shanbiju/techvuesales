import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Clock, Plus, Settings, Trash2 } from 'lucide-react';
import { dataService } from '@/services/dataService';
import { formatIstDateTime } from '@/utils/workingHours';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holExceptional, setHolExceptional] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => dataService.getSettings(),
  });

  const { data: workingHours = [] } = useQuery({
    queryKey: ['workingHours'],
    queryFn: () => dataService.getWorkingHours(),
  });

  const { data: holidays = [] } = useQuery({
    queryKey: ['holidays'],
    queryFn: () => dataService.listHolidays(),
  });

  const { data: health } = useQuery({
    queryKey: ['schedulerHealth'],
    queryFn: () => dataService.getSchedulerHealth(),
  });

  const toggleSetting = async (key: 'routine_reminders_enabled' | 'auto_carry_forward' | 'require_reschedule_approval' | 'generic_push_content' | 'morning_summary_enabled' | 'closing_summary_enabled', value: boolean) => {
    await dataService.updateSettings({ [key]: value });
    await queryClient.invalidateQueries({ queryKey: ['settings'] });
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    await dataService.addHoliday({
      holiday_date: holDate,
      name: holName.trim(),
      is_exceptional_working_day: holExceptional,
      open_time: holExceptional ? '09:30:00' : null,
      close_time: holExceptional ? '18:30:00' : null,
    });
    await queryClient.invalidateQueries({ queryKey: ['holidays'] });
    setHolDate('');
    setHolName('');
    setHolExceptional(false);
  };

  const handleRemoveHoliday = async (id: string) => {
    await dataService.removeHoliday(id);
    await queryClient.invalidateQueries({ queryKey: ['holidays'] });
  };

  const handleToggleDay = async (dow: number, current: boolean) => {
    const rule = workingHours.find((w) => w.day_of_week === dow);
    if (!rule) return;
    await dataService.updateWorkingHour({ ...rule, is_working_day: !current });
    await queryClient.invalidateQueries({ queryKey: ['workingHours'] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#040A2B]">Company &amp; Reminder Settings</h1>
        <p className="text-xs text-slate-500">Configure Asia/Kolkata working hours, holidays, and reminder engine policies</p>
      </div>

      {/* Working Hours */}
      <div className="tv-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#0047B3]" />
          <h2 className="text-base font-bold text-[#040A2B]">Working Hours (Asia/Kolkata)</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {workingHours.map((w) => (
            <div key={w.day_of_week} className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="font-semibold text-[#040A2B] w-28">{DAY_NAMES[w.day_of_week]}</span>
              <span className="text-slate-600">
                {w.is_working_day ? `${w.open_time.slice(0, 5)} – ${w.close_time.slice(0, 5)} IST` : 'Closed'}
              </span>
              <button
                type="button"
                onClick={() => void handleToggleDay(w.day_of_week, w.is_working_day)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  w.is_working_day ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {w.is_working_day ? 'Working Day' : 'Closed'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Holidays */}
      <div className="tv-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#009A3E]" />
          <h2 className="text-base font-bold text-[#040A2B]">Holidays &amp; Exceptional Working Days</h2>
        </div>
        <form onSubmit={handleAddHoliday} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date</label>
            <input type="date" required value={holDate} onChange={(e) => setHolDate(e.target.value)} className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl" />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Holiday / Event Name</label>
            <input type="text" required placeholder="e.g., Diwali / Special Working Saturday" value={holName} onChange={(e) => setHolName(e.target.value)} className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl" />
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-700 pb-1.5">
            <input type="checkbox" checked={holExceptional} onChange={(e) => setHolExceptional(e.target.checked)} />
            <span>Exceptional working day</span>
          </label>
          <button type="submit" className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl tv-btn-emerald text-xs font-semibold cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>
        {holidays.length > 0 && (
          <div className="divide-y divide-slate-100">
            {holidays.map((h) => (
              <div key={h.id} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <strong className="text-[#040A2B]">{h.holiday_date}</strong> · {h.name}{' '}
                  {h.is_exceptional_working_day && <span className="text-emerald-700">(Working)</span>}
                </div>
                <button type="button" onClick={() => void handleRemoveHoliday(h.id)} className="p-1 text-rose-600 hover:bg-rose-50 rounded">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reminder & Permission Toggles */}
      {settings && (
        <div className="tv-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#040A2B]" />
            <h2 className="text-base font-bold text-[#040A2B]">Reminder &amp; Workflow Policies</h2>
          </div>
          {(
            [
              ['routine_reminders_enabled', 'Enable 90-minute routine reminders'],
              ['auto_carry_forward', 'Automatic carry-forward to next working opening'],
              ['require_reschedule_approval', 'Require admin approval for staff reschedule requests'],
              ['generic_push_content', 'Generic lock-screen push content (hide customer names)'],
              ['morning_summary_enabled', 'Morning pending-task summary'],
              ['closing_summary_enabled', 'Closing pending-task summary'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0 text-xs sm:text-sm cursor-pointer">
              <span className="text-slate-700">{label}</span>
              <input
                type="checkbox"
                checked={settings[key]}
                onChange={(e) => void toggleSetting(key, e.target.checked)}
                className="w-4 h-4 accent-[#009A3E]"
              />
            </label>
          ))}
        </div>
      )}

      {/* System & Scheduler Health */}
      {health && (
        <div className="tv-card p-5 space-y-2 text-xs text-slate-600">
          <h2 className="text-base font-bold text-[#040A2B]">System &amp; Scheduler Health</h2>
          <div>Application Version: <strong>1.0.0</strong></div>
          <div>Last Scheduler Run: <strong>{health.last_run_at ? formatIstDateTime(health.last_run_at) : 'Never'}</strong></div>
          <div>Jobs Processed: <strong>{health.jobs_processed}</strong> · Failed: <strong>{health.jobs_failed}</strong></div>
          {health.last_error && <div className="text-rose-600">Last Error: {health.last_error}</div>}
        </div>
      )}
    </div>
  );
}
