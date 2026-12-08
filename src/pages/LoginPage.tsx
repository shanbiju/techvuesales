import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, ShieldCheck, HelpCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export function LoginPage() {
  const { signIn, isLocalPreview } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[#F6F8FB]">
      {/* Left Brand Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#040A2B] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-[#009A3E]/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 w-96 h-96 rounded-full bg-[#0047B3]/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-md">
            <img src="/branding/techvue-logo.png" alt="TechVue Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">TechVue Sales</h1>
            <p className="text-xs text-emerald-400 font-medium">Internal Sales Activity &amp; Reminder Platform</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h2 className="text-3xl font-bold leading-tight">
            Every customer follow-up, on time and accounted for.
          </h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            Plan daily, weekly, and monthly sales activities, assign tasks across the team, and stay on track with automated 90-minute working-hour reminders.
          </p>
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="text-emerald-400 font-semibold text-sm">90-Min Cycle</div>
              <div className="text-xs text-slate-300 mt-1">Automated reminders during IST working hours</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="text-sky-400 font-semibold text-sm">Zero Missed Leads</div>
              <div className="text-xs text-slate-300 mt-1">Automatic carry-forward &amp; completion remarks</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Authorized TechVue employees only · Persistent session enabled</span>
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex flex-col items-center text-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-white p-2 shadow-sm border border-slate-200 mb-3">
              <img src="/branding/techvue-logo.png" alt="TechVue Logo" className="w-full h-full object-contain" />
            </div>
            <h1 className="text-2xl font-bold text-[#040A2B]">TechVue Sales</h1>
            <p className="text-xs text-slate-500 mt-0.5">Sales Activity &amp; Reminder Platform</p>
          </div>

          <div className="tv-card p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-[#040A2B]">Sign in to your account</h2>
              <p className="text-sm text-slate-500 mt-1">
                Use your TechVue employee email and password.
              </p>
            </div>

            {error && (
              <div role="alert" className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@techvue.in"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-[#0047B3] focus:ring-2 focus:ring-[#0047B3]/20 outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-[#0047B3] focus:ring-2 focus:ring-[#0047B3]/20 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl tv-btn-primary text-sm font-semibold shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>No public registration</span>
              <button
                type="button"
                onClick={() => setShowHelp((v) => !v)}
                className="inline-flex items-center gap-1 text-[#0047B3] font-medium hover:underline cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Contact Administrator</span>
              </button>
            </div>

            {showHelp && (
              <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Employee accounts are provisioned by TechVue Management. Contact your Sales Administrator to create an account or reset a forgotten password.
              </div>
            )}

            {isLocalPreview && (
              <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                <div className="font-semibold">Local Preview Accounts:</div>
                <div>Admin: <code>admin@techvue.local</code> / <code>Admin@1234</code></div>
                <div>Staff: <code>ananya@techvue.local</code> / <code>Staff@1234</code></div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
