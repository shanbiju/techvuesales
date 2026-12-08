import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { dataService } from '@/services/dataService';
import { useAuth } from '@/contexts/AuthContext';

export function ChangePasswordModal({ forced = false, onClose }: { forced?: boolean; onClose?: () => void }) {
  const { profile, refreshProfile, signOut } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!profile) return;
    setSaving(true);
    try {
      await dataService.changeOwnPassword(profile.id, newPassword);
      await refreshProfile();
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="tv-card w-full max-w-md p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[#040A2B] text-white flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#040A2B]">
              {forced ? 'Password Change Required' : 'Change Password'}
            </h2>
            <p className="text-xs text-slate-500">
              {forced
                ? 'Please replace your temporary password before accessing TechVue Sales.'
                : 'Choose a strong password (minimum 8 characters).'}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            {forced ? (
              <button type="button" onClick={() => void signOut()} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
                Sign Out
              </button>
            ) : (
              <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl">
                Cancel
              </button>
            )}
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold rounded-xl tv-btn-emerald disabled:opacity-60">
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
