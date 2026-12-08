import { useEffect, useState } from 'react';
import { Download, KeyRound, LogOut, Shield, Smartphone, User } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ChangePasswordModal } from '@/components/ChangePasswordModal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function ProfilePage() {
  const { profile, signOut } = useAuth();
  const [changePassOpen, setChangePassOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches,
  );

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  if (!profile) return null;

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#040A2B]">My Profile</h1>
        <p className="text-xs text-slate-500">Manage your account security, mobile app installation, and session</p>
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

      {/* Mobile App (PWA) Install Card */}
      <div className="tv-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[#009A3E]" />
            <div>
              <h3 className="text-sm font-bold text-[#040A2B]">Install Mobile Web App</h3>
              <p className="text-xs text-slate-500">Use TechVue Sales full-screen on Android &amp; iPhone</p>
            </div>
          </div>
          {installPrompt && !installed && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl tv-btn-emerald text-xs font-semibold cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
          )}
        </div>
        {installed ? (
          <div className="text-xs text-emerald-700 font-medium">
            TechVue Sales is running as an installed app.
          </div>
        ) : (
          <div className="text-xs text-slate-600 space-y-1">
            <div><strong>Android (Chrome):</strong> Tap <strong>Install App</strong> above or browser menu <strong>⋮ → Add to Home screen / Install app</strong>.</div>
            <div><strong>iPhone (Safari):</strong> Tap the <strong>Share</strong> icon → <strong>Add to Home Screen</strong>.</div>
          </div>
        )}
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
