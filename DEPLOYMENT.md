# TechVue Sales — Deployment, Backup & Operations Guide

## 1. Free-Tier Limits & Caveats
- **Supabase Free**: 500 MB DB, 5 GB egress/month, 500K Edge Function invocations/month. **Inactivity policy**: Free projects pause after 7 days without API/DB activity.
- **Cloudflare Pages Free**: Unlimited bandwidth, 500 builds/month, free `*.pages.dev` HTTPS subdomain.

## 2. Supabase Cloud Setup
1. Create a new project at [supabase.com](https://supabase.com) (Region: Mumbai `ap-south-1` recommended for `Asia/Kolkata` users).
2. In **Authentication → Providers → Email**: Disable **Allow new users to sign up** (public registration disabled).
3. Apply migrations in order from `supabase/migrations/`:
   - `0001_initial_schema.sql`
   - `0002_rls_policies.sql`
   - `0003_rpc_functions.sql`
   - `0004_seed_defaults.sql`
   Or via Supabase CLI: `npx supabase db push`
4. Generate TypeScript types:
   ```bash
   npx supabase gen types typescript --project-id <PROJECT_ID> > src/types/database.ts
   ```
5. Generate VAPID keys for Web Push:
   ```bash
   npx web-push generate-vapid-keys
   ```
6. Set Edge Function secrets (never prefix with `VITE_`):
   ```bash
   npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:admin@techvue.in CRON_SECRET=...
   ```
7. Deploy Edge Functions:
   ```bash
   npx supabase functions deploy create-employee reset-employee-password manage-employee-status process-reminders dispatch-push test-notification
   ```
8. Create the first Administrator using `scripts/setup/create-first-admin.mjs` (uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from environment, never committed).
9. Configure Supabase Cron (or `pg_cron` + `pg_net`) to call `process-reminders` every minute with header `x-cron-secret: <CRON_SECRET>`.

## 3. Cloudflare Pages Setup
1. Connect GitHub repository to Cloudflare Pages.
2. Build command: `npm run build`
3. Output directory: `dist`
4. Environment variables:
   - `VITE_APP_NAME=TechVue Sales`
   - `VITE_SUPABASE_URL=https://<project>.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY=<anon_publishable_key>`
   - `VITE_VAPID_PUBLIC_KEY=<vapid_public_key>`
   - `VITE_COMPANY_TIMEZONE=Asia/Kolkata`
5. SPA routing & security headers are preconfigured in `public/_redirects` and `public/_headers`.

## 4. Backup & Recovery Strategy
- **Database Export**: Run `scripts/backup/backup-db.ps1` (or `pg_dump --format=custom --no-owner`) weekly/daily and encrypt with GPG/7-Zip before storing off-site (never in public GitHub).
- **Auth Reconciliation**: Export `auth.users` alongside `public.profiles` so UUIDs remain aligned on restore.
- **Note**: Excel/CSV exports are for reporting only and are NOT complete database backups.
