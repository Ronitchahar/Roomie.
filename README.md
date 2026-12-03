# ROOMIE

React + Vite mobile-first flat rental and flatmate discovery interface.

## Start locally
1. Copy `.env.example` to `.env` and add your Supabase Project URL and anon/public key.
2. Run `npm install`.
3. Run `npm run dev`.

## Supabase
Follow [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md) and run [`supabase/migration.sql`](./supabase/migration.sql) in your Supabase SQL Editor before signing up. The migration includes Auth profile creation, role security, Postgres tables, RLS, and Storage buckets/policies.

Signup choices: Flat Owner or Flat Finder / Flatmate (one shared seeker account). Owners open property management; the shared seeker account can access both Find a Flat and Find Flatmates.

No demo listing/profile records are bundled. Add real records through the app after connecting Supabase.
