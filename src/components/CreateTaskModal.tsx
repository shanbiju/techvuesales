import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Search, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import { istDateTimeToUtc, toIstParts } from '@/utils/workingHours';
import type { TaskPriority } from '@/types/domain';

interface CreateTaskModalProps {
  onClose: () => void;
  defaultDateKey?: string;
  defaultTime?: string;
  initialCustomerName?: string;
  initialTitle?: string;
}

export function CreateTaskModal({
  onClose,
  defaultDateKey,
  defaultTime = '09:30',
  initialCustomerName = '',
  initialTitle = '',
}: CreateTaskModalProps) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = profile?.role === 'ADMIN';

  const todayIst = toIstParts(new Date()).dateKey;
  const [title, setTitle] = useState(initialTitle);
  const [categoryId, setCategoryId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerLocation, setCustomerLocation] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [dateKey, setDateKey] = useState(defaultDateKey || todayIst);
  const [timeStr, setTimeStr] = useState(defaultTime);
  const [duration, setDuration] = useState('30');
  const [reminderInterval, setReminderInterval] = useState('90');
  const [isPersonal, setIsPersonal] = useState(!isAdmin);
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [empSearch, setEmpSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => dataService.listCategories(),
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: () => dataService.listCustomers(),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: () => dataService.listProfiles(),
    enabled: isAdmin,
  });

  const activeEmployees = useMemo(
    () =>
      employees.filter(
        (e) =>
          e.is_active &&
          (e.full_name.toLowerCase().includes(empSearch.toLowerCase()) ||
            e.employee_id.toLowerCase().includes(empSearch.toLowerCase())),
      ),
    [employees, empSearch],
  );

  const effectiveCategoryId = categoryId || categories[0]?.id || '';

  const handleCustomerPick = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
      setCustomerEmail(c.email || '');
      setCustomerLocation(c.address || '');
    }
  };

  const toggleEmployee = (id: string) => {
    setSelectedEmployees((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectAllActive = () => {
    const allIds = employees.filter((e) => e.is_active).map((e) => e.id);
    setSelectedEmployees(allIds);
  };

  const selectAllStaff = () => {
    const staffIds = employees.filter((e) => e.is_active && e.role === 'STAFF').map((e) => e.id);
    setSelectedEmployees(staffIds);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    if (!effectiveCategoryId) {
      setError('Please select a task category.');
      return;
    }
    if (!isPersonal && selectedEmployees.length === 0) {
      setError('Select at least one employee or switch to Personal Task.');
      return;
    }

    setSaving(true);
    try {
      const dueUtc = istDateTimeToUtc(dateKey, `${timeStr}:00`).toISOString();
      await dataService.createTaskWithAssignments(profile, {
        title,
        category_id: effectiveCategoryId,
        customer_id: customerId || null,
        customer_name: customerName.trim() || null,
        customer_phone: customerPhone.trim() || null,
        customer_email: customerEmail.trim() || null,
        customer_location: customerLocation.trim() || null,
        description: description.trim() || null,
        instructions: instructions.trim() || null,
        priority,
        due_at: dueUtc,
        estimated_duration_minutes: duration ? Number(duration) : null,
        reminder_interval_minutes: Number(reminderInterval) || 90,
        employee_ids: isPersonal ? [profile.id] : selectedEmployees,
        is_personal: isPersonal,
      });
      await queryClient.invalidateQueries({ queryKey: ['assignments'] });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="tv-card w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#040A2B]">
              {isAdmin && !isPersonal ? 'Create & Assign Task' : 'Create Personal Task'}
            </h2>
            <p className="text-xs text-slate-500">Scheduled in Asia/Kolkata (IST) with 90-minute reminders</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">{error}</div>
          )}

          {isAdmin && (
            <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setIsPersonal(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${!isPersonal ? 'bg-[#040A2B] text-white' : 'text-slate-600'}`}
              >
                Assign to Employees
              </button>
              <button
                type="button"
                onClick={() => setIsPersonal(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${isPersonal ? 'bg-[#040A2B] text-white' : 'text-slate-600'}`}
              >
                Personal Task
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Task Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Follow up on Q4 quotation"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <select
                value={effectiveCategoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3] bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3] bg-white"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Scheduled Date (IST) *</label>
              <input
                type="date"
                required
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Scheduled Time (IST) *</label>
              <input
                type="time"
                required
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Directory (Optional)</label>
              <select
                value={customerId}
                onChange={(e) => handleCustomerPick(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3] bg-white"
              >
                <option value="">-- Enter manually or select --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.customer_code})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Name</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer / Company"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Contact No.</label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+91 ..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reminder Interval (Minutes)</label>
              <input
                type="number"
                min={15}
                max={1440}
                value={reminderInterval}
                onChange={(e) => setReminderInterval(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Est. Duration (Minutes)</label>
              <input
                type="number"
                min={5}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Location (Optional)</label>
              <input
                type="text"
                value={customerLocation}
                onChange={(e) => setCustomerLocation(e.target.value)}
                placeholder="City / Area"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Task details..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Instructions</label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Specific instructions for the assignee..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>

            {isAdmin && !isPersonal && (
              <div className="sm:col-span-2 border border-slate-200 rounded-xl p-3 bg-slate-50">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-[#040A2B]">
                    Assign To ({selectedEmployees.length} selected)
                  </span>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={selectAllStaff} className="text-xs font-medium text-[#0047B3] hover:underline cursor-pointer">
                      Select All Staff
                    </button>
                    <button type="button" onClick={selectAllActive} className="text-xs font-medium text-[#009A3E] hover:underline cursor-pointer">
                      Select All Active
                    </button>
                    <button type="button" onClick={() => setSelectedEmployees([])} className="text-xs text-slate-500 hover:underline cursor-pointer">
                      Clear
                    </button>
                  </div>
                </div>
                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="Search employee name or ID..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {activeEmployees.map((emp) => {
                    const checked = selectedEmployees.includes(emp.id);
                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => toggleEmployee(emp.id)}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs border transition-colors cursor-pointer ${
                          checked ? 'bg-emerald-50 border-[#009A3E] text-emerald-950' : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <span className="truncate">{emp.employee_id} · {emp.full_name}</span>
                        {checked && <Check className="w-3.5 h-3.5 text-[#009A3E] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-semibold rounded-xl tv-btn-emerald disabled:opacity-60 cursor-pointer">
              {saving ? 'Saving...' : isAdmin && !isPersonal ? 'Create & Assign Task' : 'Create Personal Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
