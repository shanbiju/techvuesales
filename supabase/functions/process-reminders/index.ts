// Supabase Edge Function: process-reminders
// Invoked by Supabase Cron every minute with x-cron-secret header.
// Claims due reminder jobs atomically, enforces Asia/Kolkata working hours,
// emits at most one consolidated catch-up reminder after downtime, and enqueues push jobs.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (cronSecret && req.headers.get('x-cron-secret') !== cronSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized cron invocation' }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const adminClient = createClient(supabaseUrl, serviceKey);

  const now = new Date();
  let claimedCount = 0;
  let processedCount = 0;
  let failedCount = 0;
  let lastError: string | null = null;

  try {
    const { data: settings } = await adminClient.from('settings').select('*').eq('id', 1).single();
    if (settings && !settings.routine_reminders_enabled) {
      return new Response(JSON.stringify({ skipped: 'routine_reminders_disabled' }), { status: 200 });
    }

    const { data: isWorking } = await adminClient.rpc('is_working_time_ist', { ts_utc: now.toISOString() });
    const { data: jobs, error: claimErr } = await adminClient.rpc('claim_reminder_jobs', { p_batch_size: 25, p_lease_seconds: 60 });
    if (claimErr) throw claimErr;

    claimedCount = jobs?.length ?? 0;

    for (const job of jobs ?? []) {
      try {
        if (!isWorking) {
          // Outside working hours: carry forward to next working opening without firing notification
          const { data: nextOpen } = await adminClient.rpc('next_working_opening_ist', { after_ts_utc: now.toISOString() });
          await adminClient.from('reminder_queue').update({
            next_reminder_at: nextOpen,
            lease_expires_at: null,
          }).eq('id', job.queue_id);
          processedCount++;
          continue;
        }

        const nextCount = (job.reminder_count ?? 0) + 1;
        const idempotencyKey = `rem:${job.assignment_id}:${nextCount}:${now.toISOString().slice(0, 16)}`;

        const isOverdue = new Date(job.due_at).getTime() < now.getTime() - 60_000;
        const eventType = job.reminder_count === 0 ? 'task_due' : isOverdue ? 'task_overdue' : 'task_pending';

        const { data: eventRow, error: evErr } = await adminClient
          .from('notification_events')
          .insert({
            assignment_id: job.assignment_id,
            employee_id: job.employee_id,
            event_type: eventType,
            idempotency_key: idempotencyKey,
            payload: { title: job.task_title, reminder_count: nextCount },
          })
          .select()
          .single();

        if (!evErr && eventRow) {
          const notifTitle = settings?.generic_push_content
            ? 'TechVue Sales Reminder'
            : `${isOverdue ? 'Overdue' : 'Reminder'}: ${job.task_title}`;
          const notifBody = settings?.generic_push_content
            ? 'You have a pending sales task waiting for action.'
            : `Reminder #${nextCount} — Please complete or update this task.`;

          const { data: notif } = await adminClient
            .from('notifications')
            .insert({
              employee_id: job.employee_id,
              assignment_id: job.assignment_id,
              event_id: eventRow.id,
              type: eventType,
              title: notifTitle,
              body: notifBody,
              deep_link: `/tasks?assignment=${job.assignment_id}`,
            })
            .select()
            .single();

          if (notif) {
            const { data: subs } = await adminClient
              .from('push_subscriptions')
              .select('id')
              .eq('employee_id', job.employee_id)
              .eq('is_active', true);

            if (subs && subs.length > 0) {
              await adminClient.from('push_delivery_jobs').insert(
                subs.map((s) => ({
                  notification_id: notif.id,
                  subscription_id: s.id,
                  status: 'pending',
                })),
              );
            }
          }
        }

        // Update assignment status to overdue/pending if needed
        if (isOverdue) {
          await adminClient.from('task_assignments').update({ status: 'overdue' }).eq('id', job.assignment_id).in('status', ['scheduled', 'pending']);
        } else {
          await adminClient.from('task_assignments').update({ status: 'pending' }).eq('id', job.assignment_id).eq('status', 'scheduled');
        }

        // Compute next reminder slot (+interval, carried forward if outside working hours)
        const intervalMs = (job.reminder_interval_minutes ?? 90) * 60_000;
        const candidateNext = new Date(now.getTime() + intervalMs).toISOString();
        const { data: nextSlot } = await adminClient.rpc('next_working_opening_ist', { after_ts_utc: candidateNext });

        await adminClient.from('reminder_queue').update({
          last_reminder_at: now.toISOString(),
          next_reminder_at: nextSlot ?? candidateNext,
          reminder_count: nextCount,
          lease_expires_at: null,
          retry_count: 0,
        }).eq('id', job.queue_id);

        processedCount++;
      } catch (jobErr) {
        failedCount++;
        lastError = String(jobErr);
        await adminClient.from('reminder_queue').update({
          retry_count: (job.retry_count ?? 0) + 1,
          lease_expires_at: null,
        }).eq('id', job.queue_id);
      }
    }

    await adminClient.from('scheduler_health').update({
      last_run_at: now.toISOString(),
      last_success_at: failedCount === 0 ? now.toISOString() : undefined,
      jobs_claimed: claimedCount,
      jobs_processed: processedCount,
      jobs_failed: failedCount,
      last_error: lastError,
    }).eq('id', 1);

    return new Response(JSON.stringify({ claimedCount, processedCount, failedCount }), { status: 200 });
  } catch (err) {
    await adminClient.from('scheduler_health').update({
      last_run_at: now.toISOString(),
      last_error: String(err),
    }).eq('id', 1);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
