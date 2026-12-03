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

The migration creates or repairs `public.profiles` (including its `auth.users(id)` foreign key and ROOMIE profile columns), consolidates legacy `flatmate` and `flat_finder` profiles into the shared `flat_seeker` role, installs the Auth signup trigger and role-protection trigger, and configures Postgres tables, RLS policies, Storage buckets, and Storage ownership policies. It does not create a second profiles table, but it can update legacy role values and replace profile policies; review it before running against a live project. It ends with `NOTIFY pgrst, 'reload schema';` to refresh PostgREST's schema cache.

The signup trigger creates one profile for each Auth user and safely ignores a duplicate profile ID. The client creates a profile only when one is missing and ignores an ID conflict, so it does not overwrite an existing profile or role. If a legacy profile has no ID, the migration backfills it only when its email maps to exactly one Auth user; otherwise it stops with an error rather than discarding or guessing at existing data. Signup choices are:
- Flat Owner → saved as `flat_owner` and opens the owner property dashboard
- Flat Finder / Flatmate → one shared signup account saved as `flat_seeker`; after login the user can open both Find a Flat and Find Flatmates from the welcome dashboard. No second role-selection screen is shown.

After the main migration and the other schema migrations required by your project, run `supabase/20261203160000_add_input_validation_constraints.sql`. It adds database-side limits and allowed-value checks for profile fields, property details, roommate preferences, messages, and property coordinates; these protect writes that bypass the app UI. The checks are added as `NOT VALID` so legacy rows are not rewritten or blocked from migration. New and updated rows are checked immediately; review existing rows and validate each new constraint after resolving any legacy values that do not meet the rules.

If you still see `Could not find the table 'public.profiles' in the schema cache`, verify that the SQL ran successfully in the project matching `VITE_SUPABASE_URL`. The reload notification cannot create a missing table: run the full migration first, then reload the app.

An error such as `42703: column profiles.name_changes_used does not exist` means the table exists but that optional column is absent. The login profile query does not request that optional field, and it retries other optional columns if needed, so this error alone does not require rerunning the full migration. If Postgres confirms a column exists but the REST API reports it missing from its schema cache (`PGRST204`), refresh the Data API schema from SQL Editor with `NOTIFY pgrst, 'reload schema';`.

For an existing project that already has the ROOMIE conversations, messages, profiles, and properties tables, apply `supabase/chat-profile-preview-migration.sql` to enable the updated chat summaries and secure chat-partner previews. It only replaces the conversation-list RPC, adds a participant-authorized profile RPC, adjusts their execute grants, and refreshes the PostgREST schema cache. It does not update profile rows, roles, tables, or RLS policies. The partner RPC returns only non-email profile fields and requires the caller to belong to that property conversation.

To enable the two-change profile-name limit on an existing project without running the broader setup migration, apply `supabase/profile-name-change-limit-migration.sql`. It adds the counter and trigger, preserves non-null counter values, and does not change roles or RLS policies. Existing counter values outside `0`–`2` cause the check constraint to fail rather than being rewritten.

To enable profile age, gender, privacy controls, and the Professional Routine & Location card on an existing project, apply `supabase/profile-age-visibility-migration.sql` after the main migration (and after `supabase/chat-profile-preview-migration.sql` if that chat migration is needed). Existing profiles remain discoverable as before; age and gender are hidden until each user opts in. “People I’ve chatted with” uses existing conversation records because ROOMIE does not currently store mutual flatmate matches. The card saves current city, occupation, work status/routine, company or organization, preferred city, and up to 20 preferred localities. Preferred city/localities are stored with roommate preferences and used for location matching.

To distinguish a missing database table from a stale REST schema cache, run this check in that project's SQL Editor:
```sql
select to_regclass('public.profiles') as profiles_table;
```
If it returns `NULL`, the table was not created in `public`. If it returns `public.profiles` but REST still returns `PGRST205`, run the complete migration again to refresh PostgREST after confirming the table's columns and policies.

## 4. Auth settings
In **Authentication → URL Configuration**, set the Site URL to your web app URL (use `http://localhost:5173` for local web development) and add both of these Redirect URLs:

- `http://localhost:5173/**` for local web development and password recovery.
- `com.roomie.app://auth/callback` for Android email verification and password recovery.

The Android callback scheme is derived from the Capacitor app ID in `capacitor.config.json`. Keep email confirmation enabled. The signup request supplies `emailRedirectTo`; Supabase verifies the email first, then redirects to ROOMIE.

The default Supabase confirmation email template using `{{ .ConfirmationURL }}` is compatible. If you have customized the template, keep its confirmation link pointed to `{{ .ConfirmationURL }}` so Supabase can verify the token and apply the requested redirect. There is no email template stored in this repository; verify any dashboard-customized template there.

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
Supabase credentials and project-specific email settings are yours to configure. Review policies and legal/privacy requirements before production. Payment and commission settlement are not activated merely by creating these tables; they require separate integration work.

## Android push notifications
Push delivery is not active until Firebase and Supabase are configured. Create/register the Android app with application ID `com.roomie.app`, place the downloaded `google-services.json` at `android/app/google-services.json` (this file is currently missing from this workspace; do not replace it with a different Firebase project), configure the Firebase service-account JSON as the Supabase secret `FCM_SERVICE_ACCOUNT_JSON`, then deploy `roomie-push` to the same Supabase project. The function uses JWT verification; do not disable it. Review and apply the database changes for notification triggers and push-token RPCs before deployment. `supabase/migration.sql` includes those changes but also repairs other schema and role policies, so review it carefully before running it against a live database. Run `npx cap sync android` and rebuild the APK after configuring Firebase.

On Android 13 and newer, ROOMIE requests notification permission only after the user chooses **Enable push notifications**. If permission or app notifications have been disabled, use **Open Android notification settings** from the Alerts menu. ROOMIE checks the current state when returning to the app. Android controls each notification channel's sound and vibration choices; ROOMIE does not override them.

## Troubleshooting login

**"Invalid login credentials" (HTTP 400 from `/auth/v1/token`)** is returned by Supabase itself. It is not an app crash. It means one of:
1. No account exists for that email in the Supabase project set in `.env` (for example you signed up in a different project, or signup never completed). Tap **Sign up** and create the account in this app.
2. The password is wrong. Use **Forgot password?** to reset it (add the appropriate web URL and `com.roomie.app://auth/callback` under **Authentication → URL Configuration → Redirect URLs**).
3. The Supabase project in `.env` is not the one you are looking at in the dashboard. Compare `VITE_SUPABASE_URL` with the Project URL in **Project Settings → API**, then check **Authentication → Users** for your email.

**Signup says "Account created! Open the verification link in your email to continue."**: Supabase has email confirmation turned on. Click the link in the email; on Android, ROOMIE opens from the `com.roomie.app://auth/callback` deep link after Supabase verifies the address.

**"Database error saving new user"**: run the whole `supabase/migration.sql` in the SQL Editor of the same project and try again.

**Forgot password**: the reset link opens ROOMIE on a "Set a new password" screen.
