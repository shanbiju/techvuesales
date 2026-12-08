import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import type { TaskAssignment } from '@/types/domain';

const OUTCOMES = [
  'Successfully completed',
  'Customer unavailable',
  'Quotation sent',
  'Payment received',
  'Meeting completed',
  'Follow-up required',
  'Other',
];

export function CompleteTaskModal({
  assignment,
  onClose,
  onCreateFollowUp,
}: {
  assignment: TaskAssignment;
  onClose: () => void;
  onCreateFollowUp?: (customerName: string, title: string) => void;
}) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [outcome, setOutcome] = useState(OUTCOMES[0]);
  const [remarks, setRemarks] = useState('');
  const [scheduleFollowUp, setScheduleFollowUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (remarks.trim().length < 2) {
      setError('Completion remarks are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await dataService.completeAssignment(profile, assignment.id, outcome, remarks);
      await queryClient.invalidateQueries({ queryKey: ['assignments'] });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      onClose();
      if (scheduleFollowUp && onCreateFollowUp) {
        onCreateFollowUp(
          assignment.task?.customer_name_snapshot || '',
          `Follow-up: ${assignment.task?.title || 'Task'}`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete task');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="tv-card w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[#009A3E]" />
            <h2 className="text-base font-bold text-[#040A2B]">Complete Task</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="font-semibold text-[#040A2B]">{assignment.task?.title}</div>
            {assignment.task?.customer_name_snapshot && (
              <div className="text-slate-500 mt-0.5">Customer: {assignment.task.customer_name_snapshot}</div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">{error}</div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Completion Outcome *</label>
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white outline-none focus:border-[#009A3E]"
            >
              {OUTCOMES.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Completion Remarks *</label>
            <textarea
              required
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Summarize call/meeting outcome, next steps, or customer response..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#009A3E]"
            />
          </div>

          {onCreateFollowUp && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleFollowUp}
                onChange={(e) => setScheduleFollowUp(e.target.checked)}
                className="rounded border-slate-300 text-[#009A3E]"
              />
              <span>Create a follow-up task immediately after completing</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold rounded-xl tv-btn-emerald disabled:opacity-60 cursor-pointer">
              {saving ? 'Completing...' : 'Save & Complete'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
