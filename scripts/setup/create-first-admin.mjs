/**
 * TechVue Sales — First Administrator Initialization Script
 * Usage:
 *   SUPABASE_URL=https://... SUPABASE_SERVICE_ROLE_KEY=... ADMIN_EMAIL=... ADMIN_PASSWORD=... ADMIN_NAME="Admin Name" node scripts/setup/create-first-admin.mjs
 * Never hardcode or commit credentials.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
const fullName = process.env.ADMIN_NAME || 'TechVue Administrator';

if (!url || !serviceKey || !email || !password) {
  console.error('Missing required env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD');
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

const { data: existingAdmins } = await supabase.from('profiles').select('id, email').eq('role', 'ADMIN');
if (existingAdmins && existingAdmins.length > 0) {
  console.error('An administrator account already exists:', existingAdmins[0].email);
  process.exit(1);
}

const { data: created, error: authErr } = await supabase.auth.admin.createUser({
  email: email.trim().toLowerCase(),
  password,
  email_confirm: true,
});

if (authErr || !created.user) {
  console.error('Failed to create auth user:', authErr?.message);
  process.exit(1);
}

const { data: profile, error: profErr } = await supabase
  .from('profiles')
  .insert({
    id: created.user.id,
    email: email.trim().toLowerCase(),
    full_name: fullName,
    department: 'Management',
    designation: 'Sales Administrator',
    role: 'ADMIN',
    is_active: true,
    must_change_password: false,
  })
  .select()
  .single();

if (profErr) {
  await supabase.auth.admin.deleteUser(created.user.id);
  console.error('Failed to create admin profile (auth user rolled back):', profErr.message);
  process.exit(1);
}

console.log('First administrator created successfully:', profile.employee_id, profile.email);
