// Supabase Edge Function: manage-employee-status
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const callerClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: caller } } = await callerClient.auth.getUser();
    if (!caller) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: callerProfile } = await adminClient.from('profiles').select('role, is_active').eq('id', caller.id).single();
    if (!callerProfile || callerProfile.role !== 'ADMIN' || !callerProfile.is_active) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: corsHeaders });
    }

    const { employee_id, is_active } = await req.json();
    if (!employee_id || typeof is_active !== 'boolean') {
      return new Response(JSON.stringify({ error: 'employee_id and boolean is_active required' }), { status: 400, headers: corsHeaders });
    }
    if (employee_id === caller.id && !is_active) {
      return new Response(JSON.stringify({ error: 'Cannot disable your own active admin account' }), { status: 400, headers: corsHeaders });
    }

    await adminClient.from('profiles').update({ is_active }).eq('id', employee_id);
    if (!is_active) {
      // Pause active reminders for disabled employee while preserving history
      const { data: assignments } = await adminClient.from('task_assignments').select('id').eq('employee_id', employee_id).in('status', ['scheduled', 'pending', 'overdue']);
      const ids = (assignments ?? []).map((a) => a.id);
      if (ids.length > 0) {
        await adminClient.from('reminder_queue').update({ status: 'paused', lease_expires_at: null }).in('assignment_id', ids);
      }
      await adminClient.auth.admin.updateUserById(employee_id, { ban_duration: '876000h' });
    } else {
      await adminClient.auth.admin.updateUserById(employee_id, { ban_duration: 'none' });
    }

    await adminClient.from('activity_logs').insert({
      actor_id: caller.id,
      action: is_active ? 'employee_reactivated' : 'employee_disabled',
      entity_type: 'profile',
      entity_id: employee_id,
    });

    return new Response(JSON.stringify({ success: true, is_active }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
