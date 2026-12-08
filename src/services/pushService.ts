import { env, isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

export async function registerWebPushSubscription(employeeId: string): Promise<{ ok: boolean; reason?: string }> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { ok: false, reason: 'Web Push is not supported in this browser.' };
  }
  if (!env.vapidPublicKey) {
    return { ok: false, reason: 'VAPID public key is not configured.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, reason: 'Notification permission was denied.' };
  }

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(env.vapidPublicKey),
  });

  const json = subscription.toJSON();
  if (isSupabaseConfigured && supabase && json.endpoint && json.keys?.p256dh && json.keys?.auth) {
    const { error } = await supabase.from('push_subscriptions').upsert({
      employee_id: employeeId,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      user_agent: navigator.userAgent,
      is_active: true,
    }, { onConflict: 'endpoint' });
    if (error) return { ok: false, reason: error.message };
  }

  return { ok: true };
}
