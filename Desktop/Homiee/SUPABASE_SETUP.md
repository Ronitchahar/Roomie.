# ROOMIE — Supabase setup

The application is wired to Supabase Auth, Postgres and Storage. You must connect your own project; no credentials are included.

## 1. Create a project
Create a project at https://supabase.com, then open **Project Settings → API**. Copy the Project URL and the anon/public (publishable) key.

## 2. Configure local environment
At the project root, copy `.env.example` to `.env` and fill in:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Never put a `service_role` key in a Vite frontend environment file. Restart the dev server after changing `.env`.

## 3. Create or repair database tables and policies
In the Supabase Dashboard for the **same project URL configured in `.env`**, open **SQL Editor → New query**, paste all contents of `supabase/migration.sql`, and run it. Do this before signing up or logging in.

The migration creates or repairs `public.profiles` (including its `auth.users(id)` foreign key and all ROOMIE profile columns), consolidates legacy `flatmate` and `flat_finder` profiles into the shared `flat_seeker` role, installs the Auth signup trigger and role-protection trigger, and configures Postgres tables, RLS policies, Storage buckets, and Storage ownership policies. It is safe to rerun to repair an existing installation; it does not create a second profiles table. It ends with `NOTIFY pgrst, 'reload schema';` to refresh PostgREST's schema cache.

The signup trigger creates one profile for each Auth user and safely ignores a duplicate profile ID. The client upserts that same ID after signup to save any remaining profile fields. If a legacy profile has no ID, the migration backfills it only when its email maps to exactly one Auth user; otherwise it stops with an error rather than discarding or guessing at existing data. Signup choices are:
- Flat Owner → saved as `flat_owner` and opens the owner property dashboard
- Flat Finder / Flatmate → one shared signup account saved as `flat_seeker`; after login the user can open both Find a Flat and Find Flatmates from the welcome dashboard. No second role-selection screen is shown.

If you still see `Could not find the table 'public.profiles' in the schema cache`, verify that the SQL ran successfully in the project matching `VITE_SUPABASE_URL`. The reload notification cannot create a missing table: run the full migration first, then reload the app.

To distinguish a missing database table from a stale REST schema cache, run this check in that project's SQL Editor:
```sql
select to_regclass('public.profiles') as profiles_table;
```
If it returns `NULL`, the table was not created in `public`. If it returns `public.profiles` but REST still returns `PGRST205`, run the complete migration again to refresh PostgREST after confirming the table's columns and policies.

## 4. Auth settings
In **Authentication → URL Configuration**, set the local Site URL to `http://localhost:5173` while developing. Configure your eventual production URL before deployment. Email confirmation can remain enabled; users must confirm before sign-in if enabled.

## 5. Run
From the project folder:
```bash
npm install
npm run dev
```
Use the URL printed by Vite.

## Storage
The migration creates public `property-images` and `profile-images` buckets with an 8 MB image limit. The policies restrict authenticated uploads, updates and deletes to paths beginning with that user's UUID. Public URLs are used for discoverable listing/profile images; do not upload sensitive documents. If email confirmation is enabled, sign in after confirming to upload the optional profile photo.

## Data behavior
No demo properties or demo flatmate profiles are included. Empty database results show empty states. Email/password credentials are managed by Supabase Auth, not stored in ROOMIE tables. Role changes are blocked for normal users by a database trigger. Direct access to `profiles` is limited to the signed-in user's own row; signed-in users can read only the non-email fields deliberately exposed through `roomie_discoverable_profiles` for flatmate discovery. Profile email is never exposed through the discovery view.

## Limitations
Supabase credentials and project-specific email settings are yours to configure. Review policies and legal/privacy requirements before production. Payment/commission settlement and fully live messaging UI are not activated merely by creating these tables; they require separate integration work.

## Troubleshooting login

**"Invalid login credentials" (HTTP 400 from `/auth/v1/token`)** is returned by Supabase itself. It is not an app crash. It means one of:
1. No account exists for that email in the Supabase project set in `.env` (for example you signed up in a different project, or signup never completed). Tap **Sign up** and create the account in this app.
2. The password is wrong. Use **Forgot password?** to reset it (add `http://localhost:5173` under **Authentication → URL Configuration → Redirect URLs**).
3. The Supabase project in `.env` is not the one you are looking at in the dashboard. Compare `VITE_SUPABASE_URL` with the Project URL in **Project Settings → API**, then check **Authentication → Users** for your email.

**Signup says "Account created. Confirm your email"**: Supabase has email confirmation turned on. Click the link in the email before signing in. For local development you can turn it off under **Authentication → Providers → Email → Confirm email**.

**"Database error saving new user"**: run the whole `supabase/migration.sql` in the SQL Editor of the same project and try again.

**Forgot password**: the reset link opens ROOMIE on a "Set a new password" screen.
