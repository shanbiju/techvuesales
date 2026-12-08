import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck, Smartphone } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import { formatIstDateTime } from '@/utils/workingHours';

export function NotificationsPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: () => (profile ? dataService.listNotifications(profile.id) : Promise.resolve([])),
    enabled: Boolean(profile),
  });

  const handleMarkRead = async (id: string) => {
    await dataService.markNotificationRead(id);
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleMarkAllRead = async () => {
    if (!profile) return;
    await dataService.markAllNotificationsRead(profile.id);
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleEnablePush = async () => {
    if (typeof Notification === 'undefined') {
      setStatusMsg('Browser notifications are not supported on this device.');
      return;
    }
    const perm = await Notification.requestPermission();
    setPermission(perm);
    if (perm === 'granted') {
      setStatusMsg('Browser notification permission granted. Web Push will activate when VAPID keys are configured.');
    } else {
      setStatusMsg('Notification permission denied or dismissed.');
    }
  };

  const handleTest = async () => {
    if (!profile) return;
    await dataService.sendTestNotification(profile.id);
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('TechVue Sales Test Notification', {
        body: 'Browser notifications are working!',
        icon: '/icons/icon-512.png',
      });
    }
    setStatusMsg('Test notification sent.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#040A2B]">Notification Centre</h1>
          <p className="text-xs text-slate-500">Reading a notification never marks a task completed.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleEnablePush()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-[#040A2B] cursor-pointer"
          >
            <BellRing className="w-4 h-4 text-[#0047B3]" />
            <span>{permission === 'granted' ? 'Notifications Enabled' : 'Enable Push'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl tv-btn-cobalt text-xs font-semibold cursor-pointer"
          >
            <span>Test Notification</span>
          </button>
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark All Read</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs">{statusMsg}</div>
      )}

      {/* iPhone PWA Install Guidance */}
      <div className="tv-card p-4 flex items-start gap-3 bg-slate-50">
        <Smartphone className="w-5 h-5 text-[#0047B3] shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600">
          <strong className="text-[#040A2B]">iPhone &amp; Android Push Setup:</strong> On iOS 16.4+, open TechVue Sales in Safari, tap <strong>Share → Add to Home Screen</strong>, then launch from the Home Screen and tap <strong>Enable Push</strong>.
        </div>
      </div>

      <div className="tv-card divide-y divide-slate-100">
        {notifications.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No notifications yet.
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.is_read ? 'bg-white' : 'bg-emerald-50/40'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#009A3E] shrink-0" />}
                  <span className="text-sm font-bold text-[#040A2B]">{n.title}</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{n.body}</p>
                <div className="text-[11px] text-slate-400 mt-1">{formatIstDateTime(n.created_at)}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to={n.deep_link || '/tasks'}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-[#040A2B]"
                >
                  Open Task
                </Link>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => void handleMarkRead(n.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
