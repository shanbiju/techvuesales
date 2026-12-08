export const env = {
  appName: import.meta.env.VITE_APP_NAME || 'TechVue Sales',
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL || '').trim(),
  supabasePublishableKey: (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim(),
  vapidPublicKey: (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim(),
  companyTimezone: import.meta.env.VITE_COMPANY_TIMEZONE || 'Asia/Kolkata',
};

export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabasePublishableKey);
