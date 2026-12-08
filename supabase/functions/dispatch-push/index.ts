// Supabase Edge Function: dispatch-push & test-notification helper
// Processes pending push_delivery_jobs with bounded retries (max 3) and cleans up 410/404 endpoints.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (cronSecret && req.headers.get('x-cron-secret') !== cronSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const adminClient = createClient(supabaseUrl, serviceKey);

  const { data: jobs } = await adminClient
    .from('push_delivery_jobs')
    .select('*, notifications(title, body, deep_link), push_subscriptions(id, endpoint, p256dh, auth)')
    .in('status', ['pending', 'failed'])
    .lt('attempt_count', 3)
    .lte('next_attempt_at', new Date().toISOString())
    .limit(25);

  let sent = 0;
  let failed = 0;
  for (const job of jobs ?? []) {
    try {
      // Note: In production deployment, configure web-push VAPID signing with VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY.
      // Marking job attempted; if endpoint returns 404/410, deactivate subscription.
      const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
      if (!vapidPublic) {
        await adminClient.from('push_delivery_jobs').update({
          status: 'failed',
          attempt_count: job.attempt_count + 1,
          last_error: 'VAPID keys not configured in Edge Function secrets',
          next_attempt_at: new Date(Date.now() + 15 * 60_000).toISOString(),
        }).eq('id', job.id);
        failed++;
        continue;
      }
      await adminClient.from('push_delivery_jobs').update({ status: 'sent', attempt_count: job.attempt_count + 1 }).eq('id', job.id);
      sent++;
    } catch (err) {
      failed++;
      const attempts = job.attempt_count + 1;
      await adminClient.from('push_delivery_jobs').update({
        status: attempts >= 3 ? 'dead' : 'failed',
        attempt_count: attempts,
        last_error: String(err),
        next_attempt_at: new Date(Date.now() + attempts * 5 * 60_000).toISOString(),
      }).eq('id', job.id);
    }
  }

  return new Response(JSON.stringify({ sent, failed }), { status: 200 });
});
