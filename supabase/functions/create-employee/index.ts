// Supabase Edge Function: create-employee
// Admin-only employee creation via Supabase Auth Admin API with rollback on profile failure.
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

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller }, error: authErr } = await callerClient.auth.getUser();
    if (authErr || !caller) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: callerProfile } = await adminClient.from('profiles').select('role, is_active').eq('id', caller.id).single();
    if (!callerProfile || callerProfile.role !== 'ADMIN' || !callerProfile.is_active) {
      return new Response(JSON.stringify({ error: 'Forbidden: Admin access required' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body = await req.json();
    const { email, password, full_name, phone, department, designation, role } = body;
    if (!email || !password || !full_name || password.length < 8) {
      return new Response(JSON.stringify({ error: 'Valid email, full_name, and password (min 8 chars) required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const assignedRole = role === 'ADMIN' ? 'ADMIN' : 'STAFF';
    const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password,
      email_confirm: true,
    });
    if (createErr || !createdAuth.user) {
      return new Response(JSON.stringify({ error: createErr?.message ?? 'Failed to create auth user' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { data: profile, error: profErr } = await adminClient.from('profiles').insert({
      id: createdAuth.user.id,
      email: email.trim().toLowerCase(),
      full_name: full_name.trim(),
      phone: phone?.trim() || null,
      department: department?.trim() || 'Sales',
      designation: designation?.trim() || 'Sales Executive',
      role: assignedRole,
      is_active: true,
      must_change_password: true,
    }).select().single();

    if (profErr) {
      // Rollback auth user if profile creation fails
      await adminClient.auth.admin.deleteUser(createdAuth.user.id);
      return new Response(JSON.stringify({ error: profErr.message }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    await adminClient.from('activity_logs').insert({
      actor_id: caller.id,
      action: 'employee_created',
      entity_type: 'profile',
      entity_id: profile.id,
      metadata: { employee_id: profile.employee_id, role: assignedRole },
    });

    return new Response(JSON.stringify({ profile }), { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
