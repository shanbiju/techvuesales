import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import { isWorkingTimeIst } from '@/utils/workingHours';
import { OfflineBanner } from '@/components/OfflineBanner';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/customers', label: 'Customers', icon: Building2 },
  { to: '/employees', label: 'Employees', icon: Users, adminOnly: true },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings, adminOnly: true },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, isLocalPreview, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: () => (profile ? dataService.listNotifications(profile.id) : Promise.resolve([])),
    enabled: Boolean(profile),
    refetchInterval: 30_000,
  });

  const { data: workingHours = [] } = useQuery({
    queryKey: ['workingHours'],
    queryFn: () => dataService.getWorkingHours(),
  });

  const { data: holidays = [] } = useQuery({
    queryKey: ['holidays'],
    queryFn: () => dataService.listHolidays(),
  });

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications],
  );

  const isWorkingNow = useMemo(
    () => isWorkingTimeIst(new Date(), workingHours.length ? workingHours : undefined, holidays),
    [workingHours, holidays],
  );

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => !item.adminOnly || profile?.role === 'ADMIN'),
    [profile?.role],
  );

  const mobileBottomNav = useMemo(
    () => [
      { to: '/', label: 'Home', icon: LayoutDashboard },
      { to: '/tasks', label: 'Tasks', icon: CheckSquare },
      { to: '/calendar', label: 'Calendar', icon: CalendarDays },
      { to: '/notifications', label: 'Alerts', icon: Bell },
      { to: '/profile', label: 'Profile', icon: UserCircle },
    ],
    [],
  );

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/tasks?q=${encodeURIComponent(q)}`);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--tv-surface-canvas)] text-[var(--tv-text-primary)]">
      <OfflineBanner />
      {isLocalPreview && (
        <div className="bg-[#040A2B] text-emerald-300 text-xs px-4 py-1.5 text-center border-b border-white/10">
          Local Preview Mode — Configure <code className="text-white">.env</code> with Supabase Cloud credentials for production persistence &amp; Web Push.
        </div>
      )}

      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#040A2B] text-white shrink-0">
          <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
            <div className="w-9 h-9 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
              <img src="/branding/techvue-logo.png" alt="TechVue" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm tracking-tight truncate">TechVue Sales</div>
              <div className="text-[11px] text-emerald-400 font-medium">
                {profile?.role === 'ADMIN' ? 'Admin Portal' : 'Sales Portal'}
              </div>
            </div>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main Navigation">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#009A3E] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.to === '/notifications' && unreadCount > 0 && (
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-rose-500 text-white">
                      {unreadCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-full bg-[#0047B3] flex items-center justify-center text-xs font-bold shrink-0">
                {profile?.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{profile?.full_name}</div>
                <div className="text-xs text-slate-400 truncate">{profile?.employee_id} · {profile?.designation}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header */}
          <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <Link to="/" className="lg:hidden flex items-center gap-2 min-w-0">
                <img src="/branding/techvue-logo.png" alt="TechVue" className="w-7 h-7 object-contain" />
                <span className="font-bold text-sm text-[#040A2B] truncate">TechVue Sales</span>
              </Link>

              <form onSubmit={handleGlobalSearch} className="hidden sm:flex items-center relative w-64 md:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks, customers, IDs..."
                  aria-label="Global search"
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-100 border border-transparent focus:border-[#0047B3] focus:bg-white rounded-lg outline-none transition-colors"
                />
              </form>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <span
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                  isWorkingNow ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${isWorkingNow ? 'bg-[#009A3E]' : 'bg-slate-400'}`} />
                {isWorkingNow ? 'Working Hours (IST)' : 'Outside Hours (IST)'}
              </span>

              <Link
                to="/notifications"
                className="relative p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            </div>
          </header>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
              <div className="relative w-72 max-w-[85vw] bg-[#040A2B] text-white flex flex-col h-full z-10">
                <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-white p-1 flex items-center justify-center">
                      <img src="/branding/techvue-logo.png" alt="TechVue" className="w-full h-full object-contain" />
                    </div>
                    <span className="font-bold text-sm">TechVue Sales</span>
                  </div>
                  <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10" aria-label="Close menu">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleGlobalSearch} className="p-3 border-b border-white/10">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search tasks, customers..."
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white/10 text-white placeholder-slate-400 rounded-lg outline-none"
                    />
                  </div>
                </form>

                <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                  {visibleNav.map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname === item.to;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium ${
                          active ? 'bg-[#009A3E] text-white' : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </span>
                        {item.to === '/notifications' && unreadCount > 0 && (
                          <span className="px-2 py-0.5 text-[11px] rounded-full bg-rose-500 text-white">{unreadCount}</span>
                        )}
                      </Link>
                    );
                  })}
                </nav>

                <div className="p-4 border-t border-white/10">
                  <div className="text-sm font-semibold">{profile?.full_name}</div>
                  <div className="text-xs text-slate-400 mb-3">{profile?.employee_id} · {profile?.role}</div>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 text-xs font-medium"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Page Body */}
          <main className="flex-1 p-4 lg:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* One-handed Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30 pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium relative ${
                  active ? 'text-[#009A3E]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-rose-600" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
