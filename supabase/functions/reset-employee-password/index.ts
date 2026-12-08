// Supabase Edge Function: reset-employee-password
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

    const { employee_id, new_password } = await req.json();
    if (!employee_id || !new_password || new_password.length < 8) {
      return new Response(JSON.stringify({ error: 'Valid employee_id and new_password (min 8 chars) required' }), { status: 400, headers: corsHeaders });
    }

    const { error: updErr } = await adminClient.auth.admin.updateUserById(employee_id, { password: new_password });
    if (updErr) return new Response(JSON.stringify({ error: updErr.message }), { status: 400, headers: corsHeaders });

    await adminClient.from('profiles').update({ must_change_password: true }).eq('id', employee_id);
    await adminClient.from('activity_logs').insert({
      actor_id: caller.id,
      action: 'employee_password_reset',
      entity_type: 'profile',
      entity_id: employee_id,
    });

    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
