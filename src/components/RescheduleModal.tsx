import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import { istDateTimeToUtc, toIstParts } from '@/utils/workingHours';
import type { TaskAssignment } from '@/types/domain';

export function RescheduleModal({
  assignment,
  onClose,
}: {
  assignment: TaskAssignment;
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const ist = toIstParts(new Date(assignment.due_at));
  const [dateKey, setDateKey] = useState(ist.dateKey);
  const [timeStr, setTimeStr] = useState(
    `${String(ist.hours).padStart(2, '0')}:${String(ist.minutes).padStart(2, '0')}`,
  );
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDirect = profile?.role === 'ADMIN' || Boolean(assignment.task?.is_personal);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (reason.trim().length < 3) {
      setError('Please enter a rescheduling reason.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const newDueUtc = istDateTimeToUtc(dateKey, `${timeStr}:00`).toISOString();
      if (isDirect) {
        await dataService.rescheduleAssignment(profile, assignment.id, newDueUtc, reason);
      } else {
        await dataService.requestReschedule(profile, assignment.id, newDueUtc, reason);
      }
      await queryClient.invalidateQueries({ queryKey: ['assignments'] });
      await queryClient.invalidateQueries({ queryKey: ['rescheduleRequests'] });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reschedule');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="tv-card w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-[#0047B3]" />
            <h2 className="text-base font-bold text-[#040A2B]">
              {isDirect ? 'Reschedule Task' : 'Request Reschedule'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {!isDirect && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              This task was assigned by an administrator. The current schedule remains active until approved.
            </div>
          )}
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">{error}</div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Date (IST)</label>
              <input
                type="date"
                required
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Time (IST)</label>
              <input
                type="time"
                required
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this activity needs to be rescheduled..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold rounded-xl tv-btn-cobalt disabled:opacity-60 cursor-pointer">
              {saving ? 'Submitting...' : isDirect ? 'Confirm Reschedule' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
