import { useState } from 'react';
import { KeyRound, LogOut, Shield, User } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ChangePasswordModal } from '@/components/ChangePasswordModal';

export function ProfilePage() {
  const { profile, signOut } = useAuth();
  const [changePassOpen, setChangePassOpen] = useState(false);

  if (!profile) return null;

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#040A2B]">My Profile</h1>
        <p className="text-xs text-slate-500">Manage your account security and session</p>
      </div>

      <div className="tv-card p-6 space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#040A2B] text-white flex items-center justify-center text-lg font-bold">
            {profile.full_name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#040A2B]">{profile.full_name}</h2>
            <div className="text-xs text-slate-500">{profile.employee_id} · {profile.designation} ({profile.department})</div>
            <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
              <Shield className="w-3 h-3" /> {profile.role}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-slate-100 text-xs">
          <div>
            <span className="text-slate-400 block">Work Email</span>
            <span className="font-medium text-[#040A2B]">{profile.email}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Mobile Number</span>
            <span className="font-medium text-[#040A2B]">{profile.phone || 'Not set'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setChangePassOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#040A2B] cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>Change Password</span>
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="tv-card p-4 text-xs text-slate-600 flex items-start gap-2.5">
        <User className="w-4 h-4 text-[#0047B3] shrink-0 mt-0.5" />
        <span>
          Your session remains signed in across browser restarts and device reboots until you manually sign out or an administrator disables your account.
        </span>
      </div>

      {changePassOpen && <ChangePasswordModal onClose={() => setChangePassOpen(false)} />}
    </div>
  );
}
