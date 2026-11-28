-- ROOMIE Supabase schema and repair migration. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;
create schema if not exists public;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  role text not null default 'flat_seeker' check (role in ('flat_owner','flat_seeker','flatmate','flat_finder')),
  avatar_url text,
  bio text not null default '',
  location text not null default '',
  occupation text not null default '',
  occupation_type text not null default 'any',
  budget numeric not null default 0 check (budget >= 0),
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Repair existing installations as well as creating the table on a fresh project.
alter table public.profiles add column if not exists id uuid;
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists full_name text not null default '';
alter table public.profiles add column if not exists role text not null default 'flat_seeker';
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists bio text not null default '';
alter table public.profiles add column if not exists location text not null default '';
alter table public.profiles add column if not exists occupation text not null default '';
alter table public.profiles add column if not exists occupation_type text not null default 'any';
alter table public.profiles add column if not exists budget numeric not null default 0;
alter table public.profiles add column if not exists preferences jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Backfill legacy rows only when their email maps unambiguously to an Auth user.
update public.profiles p
set id = u.id
from auth.users u
where p.id is null
  and p.email is not null
  and lower(p.email) = lower(u.email)
  and not exists (
    select 1
    from auth.users duplicate
    where lower(duplicate.email) = lower(p.email)
      and duplicate.id <> u.id
  );

do $$
declare existing_constraint record;
begin
  if exists (select 1 from public.profiles where id is null) then
    raise exception 'ROOMIE migration stopped: profiles rows without an id could not be matched to auth.users by email. Resolve those rows before rerunning.';
  end if;

  for existing_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and position('role' in lower(pg_get_constraintdef(oid))) > 0
  loop
    execute format('alter table public.profiles drop constraint %I', existing_constraint.conname);
  end loop;

  -- Consolidate all legacy seeker roles into one account type.
  update public.profiles
  set role = case
    when role = 'flat_owner' then 'flat_owner'
    when role in ('flat_seeker','flatmate','flat_finder') then 'flat_seeker'
    else 'flat_seeker'
  end;
  alter table public.profiles alter column role set default 'flat_seeker';
  alter table public.profiles alter column role set not null;
  alter table public.profiles
    add constraint profiles_role_check check (role in ('flat_owner','flat_seeker','flatmate','flat_finder'));
  alter table public.profiles alter column id set not null;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'p'
  ) then
    alter table public.profiles add constraint profiles_pkey primary key (id);
  elsif not exists (
    select 1
    from pg_constraint c
    where c.conrelid = 'public.profiles'::regclass
      and c.contype in ('p','u')
      and c.conkey = array[(
        select attnum from pg_attribute
        where attrelid = 'public.profiles'::regclass and attname = 'id'
      )]::smallint[]
  ) then
    create unique index if not exists profiles_id_uidx on public.profiles(id);
  end if;

  if not exists (
    select 1
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.profiles'::regclass
      and c.contype = 'f'
      and c.confrelid = 'auth.users'::regclass
      and a.attname = 'id'
      and array_length(c.conkey, 1) = 1
  ) then
    alter table public.profiles
      add constraint profiles_auth_user_id_fkey foreign key (id)
      references auth.users(id) on delete cascade;
  end if;
end;
$$;

create index if not exists profiles_role_idx on public.profiles(role);

-- Only these non-email fields are intentionally exposed for flatmate discovery.
create or replace view public.roomie_discoverable_profiles
with (security_barrier = true) as
select id,full_name,avatar_url,bio,role,location,occupation,occupation_type,budget,preferences
from public.profiles
where role in ('flat_seeker','flatmate','flat_finder');

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null,
  location text not null,
  monthly_rent numeric not null check (monthly_rent > 0),
  deposit numeric not null default 0 check (deposit >= 0),
  property_type text not null default 'Room',
  bedrooms integer not null default 1 check (bedrooms >= 0),
  amenities text[] not null default '{}',
  house_rules text[] not null default '{}',
  image_urls text[] not null default '{}',
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists properties_available_created_idx on public.properties(is_available, created_at desc);
create index if not exists properties_owner_idx on public.properties(owner_id);

create table if not exists public.flatmate_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  budget text not null default 'any',
  location text not null default '',
  occupation_type text not null default 'any',
  smoking text not null default 'any',
  alcohol text not null default 'any',
  pet_preference text not null default 'any',
  sleep_schedule text not null default 'any',
  quiet_hours text not null default 'any',
  cleanliness text not null default 'any',
  lifestyle text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one uuid not null references public.profiles(id) on delete cascade,
  participant_two uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint distinct_participants check (participant_one <> participant_two)
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id, created_at);

-- Create profile automatically when a new Auth user is created.
create or replace function public.roomie_create_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  selected_role text;
  raw_budget text;
begin
  selected_role := coalesce(new.raw_user_meta_data->>'role', '');
  if selected_role in ('flatmate','flat_finder') then selected_role := 'flat_seeker'; end if;
  if selected_role not in ('flat_owner','flat_seeker','flatmate','flat_finder') then selected_role := 'flat_seeker'; end if;
  raw_budget := coalesce(new.raw_user_meta_data->>'budget', '');
  insert into public.profiles(id,email,full_name,role,location,occupation,occupation_type,bio,budget)
  values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name',''),selected_role,
    coalesce(new.raw_user_meta_data->>'location',''),coalesce(new.raw_user_meta_data->>'occupation',''),
    coalesce(new.raw_user_meta_data->>'occupation_type','any'),coalesce(new.raw_user_meta_data->>'bio',''),
    case when raw_budget ~ '^[0-9]+([.][0-9]+)?$' and length(raw_budget) <= 15 then raw_budget::numeric else 0 end)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.roomie_create_profile() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_auth_user_created on auth.users;
create trigger on_roomie_auth_user_created after insert on auth.users
for each row execute procedure public.roomie_create_profile();

-- Prevent users from elevating/changing their role through ordinary profile updates.
create or replace function public.roomie_protect_profile_role()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.role is distinct from new.role and auth.uid() = old.id then
    raise exception 'Profile role cannot be changed by the account owner';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.roomie_protect_profile_role() from PUBLIC, anon, authenticated;
drop trigger if exists protect_roomie_profile_role on public.profiles;
create trigger protect_roomie_profile_role before update on public.profiles
for each row execute procedure public.roomie_protect_profile_role();

alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.flatmate_preferences enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

do $$
declare existing_policy record;
begin
  for existing_policy in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
  loop
    execute format('drop policy %I on public.profiles', existing_policy.policyname);
  end loop;
end;
$$;
create policy "profile owner read" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profile owner insert" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "profile owner update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "available property discovery" on public.properties;
create policy "available property discovery" on public.properties for select to authenticated using (is_available = true or owner_id = auth.uid());
drop policy if exists "owner create property" on public.properties;
create policy "owner create property" on public.properties for insert to authenticated with check (owner_id = auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='flat_owner'));
drop policy if exists "owner update property" on public.properties;
create policy "owner update property" on public.properties for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "owner delete property" on public.properties;
create policy "owner delete property" on public.properties for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "own preferences read" on public.flatmate_preferences;
create policy "own preferences read" on public.flatmate_preferences for select to authenticated using (user_id = auth.uid());
drop policy if exists "own preferences insert" on public.flatmate_preferences;
create policy "own preferences insert" on public.flatmate_preferences for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "own preferences update" on public.flatmate_preferences;
create policy "own preferences update" on public.flatmate_preferences for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own preferences delete" on public.flatmate_preferences;
create policy "own preferences delete" on public.flatmate_preferences for delete to authenticated using (user_id = auth.uid());

drop policy if exists "conversation participant read" on public.conversations;
create policy "conversation participant read" on public.conversations for select to authenticated using (participant_one=auth.uid() or participant_two=auth.uid());
drop policy if exists "conversation participant create" on public.conversations;
create policy "conversation participant create" on public.conversations for insert to authenticated with check (participant_one=auth.uid() or participant_two=auth.uid());
drop policy if exists "message participant read" on public.messages;
create policy "message participant read" on public.messages for select to authenticated using (exists(select 1 from public.conversations c where c.id=conversation_id and (c.participant_one=auth.uid() or c.participant_two=auth.uid())));
drop policy if exists "message participant send" on public.messages;
create policy "message participant send" on public.messages for insert to authenticated with check (sender_id=auth.uid() and exists(select 1 from public.conversations c where c.id=conversation_id and (c.participant_one=auth.uid() or c.participant_two=auth.uid())));

-- Public read for listing/profile photos; authenticated users may upload only into their own UID folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('property-images','property-images',true,8388608,array['image/jpeg','image/png','image/webp','image/avif']),
       ('profile-images','profile-images',true,8388608,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "public read roomie images" on storage.objects;
create policy "public read roomie images" on storage.objects for select using (bucket_id in ('property-images','profile-images'));
drop policy if exists "users upload own roomie images" on storage.objects;
create policy "users upload own roomie images" on storage.objects for insert to authenticated with check (bucket_id in ('property-images','profile-images') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "users update own roomie images" on storage.objects;
create policy "users update own roomie images" on storage.objects for update to authenticated using (bucket_id in ('property-images','profile-images') and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id in ('property-images','profile-images') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "users delete own roomie images" on storage.objects;
create policy "users delete own roomie images" on storage.objects for delete to authenticated using (bucket_id in ('property-images','profile-images') and (storage.foldername(name))[1] = auth.uid()::text);

-- Email is kept in Supabase Auth and is not readable through public profile discovery.
revoke select(email) on public.profiles from PUBLIC, anon, authenticated;

-- Explicit grants: profile email remains in Auth and is never selectable from the public profile table.
revoke all on public.profiles from PUBLIC, anon, authenticated;
grant usage on schema public to authenticated;
grant select(id,full_name,role,avatar_url,bio,location,occupation,occupation_type,budget,preferences,created_at,updated_at) on public.profiles to authenticated;
grant insert(id,full_name,role,avatar_url,bio,location,occupation,occupation_type,budget,preferences) on public.profiles to authenticated;
grant update(id,role,full_name,avatar_url,bio,location,occupation,occupation_type,budget,preferences) on public.profiles to authenticated;
revoke all on public.roomie_discoverable_profiles from PUBLIC, anon, authenticated;
grant select on public.roomie_discoverable_profiles to authenticated;
grant select,insert,update,delete on public.properties,public.flatmate_preferences,public.conversations,public.messages to authenticated;

revoke all on public.profiles, public.properties, public.flatmate_preferences, public.conversations, public.messages from anon;

create table if not exists public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null check (item_type in ('property','profile')),
  item_id uuid not null,
  created_at timestamptz not null default now(),
  unique(user_id,item_type,item_id)
);
alter table public.saved_items enable row level security;
drop policy if exists "users manage their own saved items" on public.saved_items;
create policy "users manage their own saved items" on public.saved_items for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
grant select,insert,update,delete on public.saved_items to authenticated;

revoke all on public.saved_items from anon;

notify pgrst, 'reload schema';
