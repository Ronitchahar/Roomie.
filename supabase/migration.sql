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
  age smallint,
  gender text,
  show_age boolean not null default false,
  show_gender boolean not null default false,
  profile_visibility text not null default 'everyone',
  location text not null default '',
  occupation text not null default '',
  occupation_type text not null default 'any',
  work_status text not null default '',
  work_routine text not null default '',
  company text not null default '',
  budget numeric not null default 0 check (budget >= 0),
  preferences jsonb not null default '{}'::jsonb,
  name_changes_used smallint not null default 0,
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
alter table public.profiles add column if not exists age smallint;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists show_age boolean not null default false;
alter table public.profiles add column if not exists show_gender boolean not null default false;
alter table public.profiles add column if not exists profile_visibility text not null default 'everyone';
alter table public.profiles add column if not exists location text not null default '';
alter table public.profiles add column if not exists occupation text not null default '';
alter table public.profiles add column if not exists occupation_type text not null default 'any';
alter table public.profiles add column if not exists work_status text not null default '';
alter table public.profiles add column if not exists work_routine text not null default '';
alter table public.profiles add column if not exists company text not null default '';
alter table public.profiles add column if not exists budget numeric not null default 0;
alter table public.profiles add column if not exists preferences jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists name_changes_used smallint not null default 0;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.profiles'::regclass and conname='profiles_age_check'
  ) then
    alter table public.profiles add constraint profiles_age_check
      check (age is null or age between 1 and 120);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.profiles'::regclass and conname='profiles_gender_check'
  ) then
    alter table public.profiles add constraint profiles_gender_check
      check (gender is null or length(btrim(gender)) between 1 and 40);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.profiles'::regclass and conname='profiles_profile_visibility_check'
  ) then
    alter table public.profiles add constraint profiles_profile_visibility_check
      check (profile_visibility in ('everyone','connections','hidden'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.profiles'::regclass and conname='profiles_name_changes_used_check'
  ) then
    alter table public.profiles add constraint profiles_name_changes_used_check
      check (name_changes_used between 0 and 2);
  end if;
end;
$$;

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
  preferred_localities text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.flatmate_preferences
  add column if not exists preferred_localities text[] not null default '{}';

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

-- A profile can be discovered only by its selected audience; age and gender are independently opt-in.
create or replace view public.roomie_discoverable_profiles
with (security_barrier = true) as
select p.id,p.full_name,p.avatar_url,p.bio,p.role,p.location,p.occupation,p.occupation_type,p.budget,p.preferences,
  case when p.show_age then p.age else null end as age,
  case when p.show_gender then p.gender else null end as gender,
  p.work_status,p.work_routine,p.company
from public.profiles p
where p.role in ('flat_seeker','flatmate','flat_finder')
  and (
    p.profile_visibility='everyone'
    or (
      p.profile_visibility='connections'
      and exists (
        select 1
        from public.conversations c
        where (c.participant_one=auth.uid() and c.participant_two=p.id)
          or (c.participant_two=auth.uid() and c.participant_one=p.id)
      )
    )
  );

create table if not exists public.property_rent_offers (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  parent_offer_id uuid references public.property_rent_offers(id) on delete set null,
  offered_rent numeric not null check (offered_rent > 0),
  status text not null default 'pending' check (status in ('pending','accepted','rejected','countered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists property_rent_offers_conversation_idx on public.property_rent_offers(conversation_id, created_at);
create unique index if not exists property_rent_offers_one_pending_idx
  on public.property_rent_offers(conversation_id) where status='pending';
alter table public.property_rent_offers enable row level security;
revoke all on public.property_rent_offers from PUBLIC, anon, authenticated;

create table if not exists public.property_visit_requests (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  proposed_by uuid not null references public.profiles(id) on delete cascade,
  parent_request_id uuid references public.property_visit_requests(id) on delete set null,
  visit_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','confirmed','declined','rescheduled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists property_visit_requests_conversation_idx on public.property_visit_requests(conversation_id, created_at);
create unique index if not exists property_visit_requests_one_pending_idx
  on public.property_visit_requests(conversation_id) where status='pending';
alter table public.property_visit_requests enable row level security;
revoke all on public.property_visit_requests from PUBLIC, anon, authenticated;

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

create or replace function public.roomie_limit_profile_name_changes()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  new.full_name := btrim(new.full_name);
  new.name_changes_used := old.name_changes_used;
  if new.full_name is distinct from btrim(old.full_name) then
    if length(new.full_name) < 2 or length(new.full_name) > 80
      or new.full_name ~ '[[:cntrl:]]' then
      raise exception 'Name must be between 2 and 80 characters and contain no control characters.';
    end if;
    if old.name_changes_used >= 2 then
      raise exception 'The two allowed profile name changes have already been used.';
    end if;
    new.name_changes_used := old.name_changes_used + 1;
  end if;
  return new;
end;
$$;
revoke all on function public.roomie_limit_profile_name_changes() from PUBLIC, anon, authenticated;
drop trigger if exists limit_roomie_profile_name_changes on public.profiles;
create trigger limit_roomie_profile_name_changes before update on public.profiles
for each row execute procedure public.roomie_limit_profile_name_changes();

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
grant select(id,full_name,role,avatar_url,bio,age,gender,show_age,show_gender,profile_visibility,location,occupation,occupation_type,work_status,work_routine,company,budget,preferences,name_changes_used,created_at,updated_at) on public.profiles to authenticated;
grant insert(id,full_name,role,avatar_url,bio,location,occupation,occupation_type,budget,preferences) on public.profiles to authenticated;
grant update(id,role,full_name,avatar_url,bio,age,gender,show_age,show_gender,profile_visibility,location,occupation,occupation_type,work_status,work_routine,company,budget,preferences) on public.profiles to authenticated;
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

-- Remove saved-property records as soon as their property listing is deleted.
create or replace function public.roomie_cleanup_deleted_property_saved_items()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  delete from public.saved_items
  where item_type='property' and item_id=old.id;
  delete from public.property_interests
  where property_id=old.id;
  return old;
end;
$$;
revoke all on function public.roomie_cleanup_deleted_property_saved_items() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_property_deleted on public.properties;
create trigger on_roomie_property_deleted
after delete on public.properties
for each row execute procedure public.roomie_cleanup_deleted_property_saved_items();

-- Property inquiries: an explicit, owner-visible record of a seeker being interested.
create table if not exists public.property_interests (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  seeker_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'interested' check (status in ('interested','contacted','negotiating','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(property_id,seeker_id)
);
create index if not exists property_interests_property_idx on public.property_interests(property_id, created_at desc);
create index if not exists property_interests_seeker_idx on public.property_interests(seeker_id, created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text,
  actor_avatar_url text,
  notification_type text not null check (notification_type in ('property_interest','new_message','visit_proposed','visit_confirmed','visit_declined')),
  title text not null,
  body text not null,
  property_id uuid references public.properties(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  source_id uuid,
  push_sent_at timestamptz,
  push_lease_until timestamptz,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table public.notifications add column if not exists actor_name text;
alter table public.notifications add column if not exists actor_avatar_url text;
alter table public.notifications add column if not exists source_id uuid;
alter table public.notifications add column if not exists push_sent_at timestamptz;
alter table public.notifications add column if not exists push_lease_until timestamptz;
update public.notifications n
set actor_name=p.full_name,actor_avatar_url=p.avatar_url
from public.profiles p
where n.actor_id=p.id and n.actor_name is null;
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
  check (notification_type in (
    'property_interest','new_message','visit_proposed','visit_confirmed','visit_declined',
    'profile_saved','property_updated','rent_offer_created','rent_offer_accepted','rent_offer_rejected',
    'property_match','flatmate_match','visit_reminder','rent_offer_pending',
    'profile_incomplete','profile_complete','welcome','listing_summary'
  ));
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);
create index if not exists notifications_user_unread_idx on public.notifications(user_id) where read_at is null;
create unique index if not exists notifications_source_event_unique_idx
  on public.notifications(notification_type,source_id) where source_id is not null;
alter table public.notifications enable row level security;
revoke all on public.notifications from PUBLIC, anon, authenticated;
grant select on public.notifications to authenticated;
grant update(read_at) on public.notifications to authenticated;
drop policy if exists "users read own notifications" on public.notifications;
create policy "users read own notifications" on public.notifications for select to authenticated using (user_id=auth.uid());
drop policy if exists "users mark own notifications read" on public.notifications;
create policy "users mark own notifications read" on public.notifications for update to authenticated
using (user_id=auth.uid()) with check (user_id=auth.uid());
alter table public.notifications replica identity full;

create table if not exists public.roomie_push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform='android'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant all on public.notifications, public.roomie_push_tokens to service_role;
create index if not exists roomie_push_tokens_user_idx on public.roomie_push_tokens(user_id);
alter table public.roomie_push_tokens enable row level security;
revoke all on public.roomie_push_tokens from PUBLIC, anon, authenticated;

create or replace function public.roomie_register_push_token(p_token text,p_platform text)
returns void language plpgsql security definer set search_path=''
as $$
declare changed_rows integer;
begin
  if auth.uid() is null or p_platform<>'android' or p_token is null
    or length(p_token)<20 or length(p_token)>4096 then
    raise exception 'Invalid push token registration.';
  end if;
  insert into public.roomie_push_tokens(token,user_id,platform)
  values(p_token,auth.uid(),p_platform)
  on conflict(token) do update
  set user_id=excluded.user_id,platform=excluded.platform,updated_at=now()
  where public.roomie_push_tokens.user_id=auth.uid();
  get diagnostics changed_rows = row_count;
  if changed_rows=0 then
    raise exception 'This device token is registered to another ROOMIE account.';
  end if;
end;
$$;

create or replace function public.roomie_remove_push_token(p_token text)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if auth.uid() is null or p_token is null then raise exception 'Invalid push token removal.'; end if;
  delete from public.roomie_push_tokens where token=p_token and user_id=auth.uid();
end;
$$;
revoke all on function public.roomie_register_push_token(text,text) from PUBLIC, anon;
revoke all on function public.roomie_remove_push_token(text) from PUBLIC, anon;
grant execute on function public.roomie_register_push_token(text,text) to authenticated;
grant execute on function public.roomie_remove_push_token(text) to authenticated;

create or replace function public.roomie_claim_push_delivery(p_notification_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
  update public.notifications
  set push_lease_until=now()+interval '60 seconds'
  where id=p_notification_id and push_sent_at is null
    and (push_lease_until is null or push_lease_until<now());
  return found;
end;
$$;

create or replace function public.roomie_finish_push_delivery(p_notification_id uuid,p_sent boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
  update public.notifications
  set push_sent_at=case when p_sent then now() else push_sent_at end,
      push_lease_until=null
  where id=p_notification_id;
end;
$$;
revoke all on function public.roomie_claim_push_delivery(uuid) from PUBLIC, anon, authenticated;
revoke all on function public.roomie_finish_push_delivery(uuid,boolean) from PUBLIC, anon, authenticated;
grant execute on function public.roomie_claim_push_delivery(uuid) to service_role;
grant execute on function public.roomie_finish_push_delivery(uuid,boolean) to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname='supabase_realtime' and schemaname='public' and tablename='notifications'
    ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

alter table public.conversations add column if not exists property_id uuid references public.properties(id) on delete set null;
create index if not exists conversations_property_idx on public.conversations(property_id);

alter table public.property_interests enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

revoke all on public.property_interests from PUBLIC, anon, authenticated;
grant usage on schema public to authenticated;
grant select,insert,update on public.property_interests to authenticated;

drop policy if exists "interest owners read" on public.property_interests;
create policy "interest owners read" on public.property_interests for select to authenticated using (
  seeker_id = auth.uid() or exists (
    select 1 from public.properties p where p.id=property_id and p.owner_id=auth.uid()
  )
);
drop policy if exists "interest seekers insert" on public.property_interests;
create policy "interest seekers insert" on public.property_interests for insert to authenticated with check (
  seeker_id=auth.uid() and exists (
    select 1 from public.properties p where p.id=property_id and p.owner_id<>auth.uid() and p.is_available=true
  )
);

create or replace function public.roomie_mark_property_interest(p_property_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare result_id uuid;
begin
  insert into public.property_interests(property_id,seeker_id,status)
  select p.id,auth.uid(),'interested'
  from public.properties p
  where p.id=p_property_id and p.owner_id<>auth.uid() and p.is_available=true
  on conflict(property_id,seeker_id) do update set status='interested',updated_at=now()
  returning id into result_id;
  if result_id is null then raise exception 'Property is unavailable or cannot be marked interested.'; end if;
  return result_id;
end;
$$;

create or replace function public.roomie_owner_property_interests()
returns table(
  interest_id uuid, property_id uuid, property_title text, property_location text,
  seeker_id uuid, seeker_name text, seeker_location text, seeker_occupation text,
  status text, created_at timestamptz
) language sql security definer set search_path=''
as $$
  select i.id,p.id,p.title,p.location,pf.id,
         coalesce(pf.full_name,'ROOMIE member'),coalesce(pf.location,''),coalesce(pf.occupation,'Not specified'),
         i.status,i.created_at
  from public.property_interests i
  join public.properties p on p.id=i.property_id
  join public.profiles pf on pf.id=i.seeker_id
  where p.owner_id=auth.uid()
  order by i.created_at desc;
$$;

create or replace function public.roomie_update_property_interest_status(p_interest_id uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if p_status is null or p_status not in ('interested','contacted','negotiating','closed') then
    raise exception 'Invalid interest status.';
  end if;
  update public.property_interests i
  set status=p_status,updated_at=now()
  from public.properties p
  where i.id=p_interest_id
    and p.id=i.property_id
    and p.owner_id=auth.uid();
  if not found then
    raise exception 'Interest not found or not authorized.';
  end if;
end;
$$;

create or replace function public.roomie_get_property_conversation(p_property_id uuid,p_seeker_id uuid default null)
returns uuid language plpgsql security definer set search_path=''
as $$
declare owner_id uuid; seeker uuid; conversation uuid;
begin
  select p.owner_id into owner_id from public.properties p where p.id=p_property_id;
  if owner_id is null then raise exception 'Property not found.'; end if;
  seeker := coalesce(p_seeker_id,auth.uid());
  if auth.uid()<>owner_id and auth.uid()<>seeker then raise exception 'Not authorized.'; end if;
  if not exists(select 1 from public.property_interests i where i.property_id=p_property_id and i.seeker_id=seeker) then
    raise exception 'A property interest is required before chat.';
  end if;
  select c.id into conversation from public.conversations c
  where c.property_id=p_property_id
    and ((c.participant_one=owner_id and c.participant_two=seeker)
      or (c.participant_one=seeker and c.participant_two=owner_id))
  limit 1;
  if conversation is null then
    insert into public.conversations(participant_one,participant_two,property_id)
    values(owner_id,seeker,p_property_id)
    returning id into conversation;
  end if;
  return conversation;
end;
$$;

create or replace function public.roomie_send_property_message(p_conversation_id uuid,p_content text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare message_id uuid;
begin
  if coalesce(btrim(p_content),'')='' then raise exception 'Message cannot be empty.'; end if;
  if length(p_content)>2000 then raise exception 'Message is too long.'; end if;
  if not exists(select 1 from public.conversations c where c.id=p_conversation_id and (c.participant_one=auth.uid() or c.participant_two=auth.uid())) then
    raise exception 'Not authorized to send this message.';
  end if;
  insert into public.messages(conversation_id,sender_id,content)
  values(p_conversation_id,auth.uid(),btrim(p_content))
  returning id into message_id;
  return message_id;
end;
$$;

create or replace function public.roomie_property_messages(p_conversation_id uuid)
returns table(id uuid,sender_id uuid,content text,created_at timestamptz)
language sql security definer set search_path=''
as $$
  select m.id,m.sender_id,m.content,m.created_at
  from public.messages m
  join public.conversations c on c.id=m.conversation_id
  where m.conversation_id=p_conversation_id
    and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  order by m.created_at asc;
$$;

drop function if exists public.roomie_property_conversations();
create or replace function public.roomie_property_conversations()
returns table(
  conversation_id uuid,
  property_id uuid,
  property_title text,
  participant_id uuid,
  participant_name text,
  participant_avatar_url text,
  latest_message text,
  updated_at timestamptz,
  unread_count bigint
) language sql security definer set search_path=''
as $$
  select c.id,c.property_id,p.title,
         case when c.participant_one=auth.uid() then c.participant_two else c.participant_one end,
         coalesce(pf.full_name,'ROOMIE member'),
         pf.avatar_url,
         latest_message.content,
         coalesce(latest_message.created_at,c.created_at),
         (select count(*) from public.messages m
          where m.conversation_id=c.id and m.sender_id<>auth.uid() and m.read_at is null)
  from public.conversations c
  join public.properties p on p.id=c.property_id
  join public.profiles pf on pf.id=case
    when c.participant_one=auth.uid() then c.participant_two
    else c.participant_one
  end
  left join lateral (
    select m.content,m.created_at
    from public.messages m
    where m.conversation_id=c.id
    order by m.created_at desc
    limit 1
  ) latest_message on true
  where c.property_id is not null
    and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  order by 8 desc;
$$;

drop function if exists public.roomie_conversation_partner_profile(uuid);
create function public.roomie_conversation_partner_profile(p_conversation_id uuid)
returns table(
  participant_id uuid,
  full_name text,
  avatar_url text,
  bio text,
  age smallint,
  gender text,
  role text,
  location text,
  occupation text,
  occupation_type text,
  work_status text,
  work_routine text,
  company text,
  budget numeric,
  preferences jsonb,
  property_id uuid,
  property_title text,
  property_location text,
  property_type text
) language sql security definer set search_path=''
as $$
  select other_profile.id,other_profile.full_name,other_profile.avatar_url,other_profile.bio,
    case when other_profile.show_age then other_profile.age else null end,
    case when other_profile.show_gender then other_profile.gender else null end,
    other_profile.role,other_profile.location,other_profile.occupation,other_profile.occupation_type,
    other_profile.work_status,other_profile.work_routine,other_profile.company,
    other_profile.budget,
    case when other_profile.role in ('flat_seeker','flatmate','flat_finder') then other_profile.preferences else null end,
    c.property_id,p.title,p.location,p.property_type
  from public.conversations c
  join public.properties p on p.id=c.property_id
  join public.profiles other_profile on other_profile.id=case
    when c.participant_one=auth.uid() then c.participant_two
    when c.participant_two=auth.uid() then c.participant_one
    else null
  end
  where c.id=p_conversation_id
    and (c.participant_one=auth.uid() or c.participant_two=auth.uid());
$$;
revoke all on function public.roomie_conversation_partner_profile(uuid) from PUBLIC, anon;
grant execute on function public.roomie_conversation_partner_profile(uuid) to authenticated;

create or replace function public.roomie_mark_property_messages_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if not exists(
    select 1 from public.conversations c
    where c.id=p_conversation_id
      and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  ) then
    raise exception 'Not authorized to read this conversation.';
  end if;
  update public.messages
  set read_at=now()
  where conversation_id=p_conversation_id
    and sender_id<>auth.uid()
    and read_at is null;
end;
$$;

create or replace function public.roomie_notify_property_interest()
returns trigger language plpgsql security definer set search_path=''
as $$
declare listing_owner uuid; listing_title text; actor_name_value text; actor_avatar_value text;
begin
  select p.owner_id,p.title into listing_owner,listing_title
  from public.properties p where p.id=new.property_id;
  if listing_owner is not null and listing_owner<>new.seeker_id then
    select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value
    from public.profiles p where p.id=new.seeker_id;
    insert into public.notifications(
      user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,source_id
    ) values(
      listing_owner,new.seeker_id,actor_name_value,actor_avatar_value,'property_interest','New property interest',
      'A flat seeker is interested in your listing: ' || coalesce(listing_title,'your property'),
      new.property_id,new.id
    ) on conflict(notification_type,source_id) where source_id is not null do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.roomie_notify_property_interest() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_property_interest_created on public.property_interests;
create trigger on_roomie_property_interest_created
after insert on public.property_interests
for each row execute procedure public.roomie_notify_property_interest();

create or replace function public.roomie_notify_property_update()
returns trigger language plpgsql security definer set search_path=''
as $$
declare actor_name_value text; actor_avatar_value text; recipient record;
begin
  if old.title is not distinct from new.title
    and old.description is not distinct from new.description
    and old.location is not distinct from new.location
    and old.monthly_rent is not distinct from new.monthly_rent
    and old.deposit is not distinct from new.deposit
    and old.property_type is not distinct from new.property_type
    and old.bedrooms is not distinct from new.bedrooms
    and old.amenities is not distinct from new.amenities
    and old.house_rules is not distinct from new.house_rules
    and old.image_urls is not distinct from new.image_urls
    and old.is_available is not distinct from new.is_available then
    return new;
  end if;
  select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value
  from public.profiles p where p.id=new.owner_id;
  for recipient in
    select distinct i.seeker_id
    from public.property_interests i
    where i.property_id=new.id and i.seeker_id<>new.owner_id
  loop
    insert into public.notifications(
      user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,source_id
    ) values(
      recipient.seeker_id,new.owner_id,actor_name_value,actor_avatar_value,'property_updated',
      'A property you follow was updated','A listing you expressed interest in has new details.',
      new.id,gen_random_uuid()
    );
  end loop;
  return new;
end;
$$;
revoke all on function public.roomie_notify_property_update() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_property_updated on public.properties;
create trigger on_roomie_property_updated
after update of title,description,location,monthly_rent,deposit,property_type,bedrooms,amenities,house_rules,image_urls,is_available
on public.properties
for each row execute procedure public.roomie_notify_property_update();

create or replace function public.roomie_notify_new_property_message()
returns trigger language plpgsql security definer set search_path=''
as $$
declare recipient_id uuid; listing_title text; actor_name_value text; actor_avatar_value text;
begin
  select
    case when c.participant_one=new.sender_id then c.participant_two else c.participant_one end,
    p.title
  into recipient_id,listing_title
  from public.conversations c
  left join public.properties p on p.id=c.property_id
  where c.id=new.conversation_id and c.property_id is not null;
  if recipient_id is not null then
    select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value
    from public.profiles p where p.id=new.sender_id;
    insert into public.notifications(
      user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,conversation_id,source_id
    )
    select recipient_id,new.sender_id,actor_name_value,actor_avatar_value,'new_message',
      'New message about ' || coalesce(listing_title,'your property'),
      'You received a new message.',
      c.property_id,new.conversation_id,new.id
    from public.conversations c
    where c.id=new.conversation_id
    on conflict(notification_type,source_id) where source_id is not null do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.roomie_notify_new_property_message() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_property_message_created on public.messages;
create trigger on_roomie_property_message_created
after insert on public.messages
for each row execute procedure public.roomie_notify_new_property_message();

create or replace function public.roomie_notify_visit_proposed()
returns trigger language plpgsql security definer set search_path=''
as $$
declare recipient_id uuid; listing_title text; actor_name_value text; actor_avatar_value text;
begin
  select
    case when c.participant_one=new.proposed_by then c.participant_two else c.participant_one end,
    p.title
  into recipient_id,listing_title
  from public.conversations c
  left join public.properties p on p.id=c.property_id
  where c.id=new.conversation_id and c.property_id is not null;
  if recipient_id is not null then
    select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value
    from public.profiles p where p.id=new.proposed_by;
    insert into public.notifications(
      user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,conversation_id,source_id
    )
    select recipient_id,new.proposed_by,actor_name_value,actor_avatar_value,'visit_proposed','Property visit proposed',
      'A visit time was proposed for ' || coalesce(listing_title,'your property'),
      c.property_id,new.conversation_id,new.id
    from public.conversations c where c.id=new.conversation_id
    on conflict(notification_type,source_id) where source_id is not null do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.roomie_notify_visit_proposed() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_visit_proposed on public.property_visit_requests;
create trigger on_roomie_visit_proposed
after insert on public.property_visit_requests
for each row execute procedure public.roomie_notify_visit_proposed();

create or replace function public.roomie_notify_visit_response()
returns trigger language plpgsql security definer set search_path=''
as $$
declare listing_title text; response_type text; response_title text; response_body text;
  actor_name_value text; actor_avatar_value text;
begin
  if old.status='pending' and new.status in ('confirmed','declined') then
    select p.title into listing_title
    from public.conversations c
    left join public.properties p on p.id=c.property_id
    where c.id=new.conversation_id;
    response_type := case when new.status='confirmed' then 'visit_confirmed' else 'visit_declined' end;
    response_title := case when new.status='confirmed' then 'Property visit confirmed' else 'Property visit declined' end;
    response_body := case when new.status='confirmed'
      then 'Your proposed visit was confirmed for ' || coalesce(listing_title,'the property')
      else 'Your proposed visit was declined for ' || coalesce(listing_title,'the property')
    end;
    select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value
    from public.profiles p where p.id=auth.uid();
    insert into public.notifications(
      user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,conversation_id,source_id
    )
    select new.proposed_by,auth.uid(),actor_name_value,actor_avatar_value,response_type,response_title,response_body,
      c.property_id,new.conversation_id,new.id
    from public.conversations c where c.id=new.conversation_id
    on conflict(notification_type,source_id) where source_id is not null do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.roomie_notify_visit_response() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_visit_response on public.property_visit_requests;
create trigger on_roomie_visit_response
after update of status on public.property_visit_requests
for each row execute procedure public.roomie_notify_visit_response();

create or replace function public.roomie_notify_profile_saved()
returns trigger language plpgsql security definer set search_path=''
as $$
declare target_name text; target_avatar text; actor_name_value text; actor_avatar_value text;
begin
  if new.item_type<>'profile' or new.item_id=new.user_id then return new; end if;
  select p.full_name,p.avatar_url into target_name,target_avatar
  from public.profiles p where p.id=new.item_id and p.role in ('flat_seeker','flatmate','flat_finder');
  if target_name is null then return new; end if;
  select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value
  from public.profiles p where p.id=new.user_id;
  insert into public.notifications(
    user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,source_id
  ) values(
    new.item_id,new.user_id,actor_name_value,actor_avatar_value,'profile_saved',
    'Someone saved your profile','A ROOMIE member added your profile to their saved list.',new.id
  ) on conflict(notification_type,source_id) where source_id is not null do nothing;
  return new;
end;
$$;
revoke all on function public.roomie_notify_profile_saved() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_profile_saved on public.saved_items;
create trigger on_roomie_profile_saved after insert on public.saved_items
for each row execute procedure public.roomie_notify_profile_saved();

create or replace function public.roomie_notify_rent_offer_created()
returns trigger language plpgsql security definer set search_path=''
as $$
declare recipient_id uuid; listing_title text; actor_name_value text; actor_avatar_value text;
begin
  select case when c.participant_one=new.created_by then c.participant_two else c.participant_one end,p.title
  into recipient_id,listing_title
  from public.conversations c left join public.properties p on p.id=c.property_id
  where c.id=new.conversation_id and (c.participant_one=new.created_by or c.participant_two=new.created_by);
  if recipient_id is null then return new; end if;
  select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value
  from public.profiles p where p.id=new.created_by;
  insert into public.notifications(
    user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,conversation_id,source_id
  ) select recipient_id,new.created_by,actor_name_value,actor_avatar_value,'rent_offer_created','New rent offer',
    'A ROOMIE member made a rent offer for ' || coalesce(listing_title,'your property'),
    c.property_id,new.conversation_id,new.id
  from public.conversations c where c.id=new.conversation_id
  on conflict(notification_type,source_id) where source_id is not null do nothing;
  return new;
end;
$$;
revoke all on function public.roomie_notify_rent_offer_created() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_rent_offer_created on public.property_rent_offers;
create trigger on_roomie_rent_offer_created after insert on public.property_rent_offers
for each row execute procedure public.roomie_notify_rent_offer_created();

create or replace function public.roomie_notify_rent_offer_response()
returns trigger language plpgsql security definer set search_path=''
as $$
declare recipient_id uuid; listing_title text; actor_name_value text; actor_avatar_value text;
  response_type text; response_title text;
begin
  if old.status<>'pending' or new.status not in ('accepted','rejected') then return new; end if;
  select case when c.participant_one=auth.uid() then c.participant_two else c.participant_one end,p.title
  into recipient_id,listing_title
  from public.conversations c left join public.properties p on p.id=c.property_id
  where c.id=new.conversation_id and (c.participant_one=auth.uid() or c.participant_two=auth.uid());
  if recipient_id is null then return new; end if;
  select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value from public.profiles p where p.id=auth.uid();
  response_type := case when new.status='accepted' then 'rent_offer_accepted' else 'rent_offer_rejected' end;
  response_title := case when new.status='accepted' then 'Rent offer accepted' else 'Rent offer declined' end;
  insert into public.notifications(
    user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,conversation_id,source_id
  ) select recipient_id,auth.uid(),actor_name_value,actor_avatar_value,response_type,response_title,
    case when new.status='accepted' then 'Your rent offer was accepted.' else 'Your rent offer was declined.' end,
    c.property_id,new.conversation_id,new.id
  from public.conversations c where c.id=new.conversation_id
  on conflict(notification_type,source_id) where source_id is not null do nothing;
  return new;
end;
$$;
revoke all on function public.roomie_notify_rent_offer_response() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_rent_offer_response on public.property_rent_offers;
create trigger on_roomie_rent_offer_response after update of status on public.property_rent_offers
for each row execute procedure public.roomie_notify_rent_offer_response();

create or replace function public.roomie_notify_property_match()
returns trigger language plpgsql security definer set search_path=''
as $$
declare preference record;
begin
  if new.is_available is distinct from true then return new; end if;
  for preference in
    select f.user_id, f.location, f.preferred_localities, f.budget
    from public.flatmate_preferences f
    where f.user_id <> new.owner_id
  loop
    if (
      (preference.location='' and cardinality(preference.preferred_localities)=0)
      or (preference.location<>'' and lower(new.location) like '%' || lower(preference.location) || '%')
      or exists (
        select 1
        from unnest(preference.preferred_localities) as preferred_locality(locality)
        where lower(new.location) like '%' || lower(locality) || '%'
      )
    ) and (
      preference.budget='any'
      or (preference.budget='under-9000' and new.monthly_rent<=9000)
      or (preference.budget='9001-12000' and new.monthly_rent>9000 and new.monthly_rent<=12000)
      or (preference.budget='over-12000' and new.monthly_rent>12000)
    ) then
      insert into public.notifications(
        user_id,actor_id,notification_type,title,body,property_id,source_id
      ) values(
        preference.user_id,new.owner_id,'property_match','New property match',
        'A property matching your preferences is now available: ' || new.title,
        new.id,gen_random_uuid()
      );
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.roomie_notify_property_match() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_property_match_created on public.properties;
create trigger on_roomie_property_match_created
after insert or update of is_available on public.properties
for each row execute procedure public.roomie_notify_property_match();

create or replace function public.roomie_notify_flatmate_match()
returns trigger language plpgsql security definer set search_path=''
as $$
declare preference record;
begin
  if new.role not in ('flat_seeker','flatmate','flat_finder') then return new; end if;
  for preference in
    select f.user_id,f.location,f.preferred_localities,f.budget,f.occupation_type,
      f.smoking,f.alcohol,f.pet_preference,f.sleep_schedule,f.quiet_hours,f.cleanliness,f.lifestyle
    from public.flatmate_preferences f
    where f.user_id<>new.id
  loop
    if (
      (preference.location='' and cardinality(preference.preferred_localities)=0)
      or (preference.location<>'' and lower(new.location) like '%' || lower(preference.location) || '%')
      or exists (
        select 1
        from unnest(preference.preferred_localities) as preferred_locality(locality)
        where lower(new.location) like '%' || lower(locality) || '%'
      )
    ) and (
      preference.occupation_type='any' or new.occupation_type=preference.occupation_type
    ) and (
      preference.budget='any'
      or (preference.budget='under-9000' and new.budget<=9000)
      or (preference.budget='9001-12000' and new.budget>9000 and new.budget<=12000)
      or (preference.budget='over-12000' and new.budget>12000)
    ) then
      insert into public.notifications(
        user_id,actor_id,notification_type,title,body,source_id
      ) values(
        preference.user_id,new.id,'flatmate_match','New flatmate match',
        coalesce(new.full_name,'A ROOMIE member') || ' matches your flatmate preferences.',
        gen_random_uuid()
      );
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.roomie_notify_flatmate_match() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_flatmate_match_created on public.profiles;
create trigger on_roomie_flatmate_match_created
after insert or update of location,budget,occupation_type on public.profiles
for each row execute procedure public.roomie_notify_flatmate_match();

create or replace function public.roomie_create_reminder_notifications()
returns integer language plpgsql security definer set search_path=''
as $$
declare visit record; offer record; inserted_count integer:=0;
begin
  for visit in
    select v.id,v.conversation_id,v.visit_at,c.property_id
    from public.property_visit_requests v
    join public.conversations c on c.id=v.conversation_id
    where v.status='confirmed'
      and v.visit_at>now()
      and v.visit_at<=now()+interval '24 hours'
      and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  loop
    insert into public.notifications(
      user_id,notification_type,title,body,property_id,conversation_id,source_id
    ) values(
      auth.uid(),'visit_reminder','Upcoming property visit',
      'Your property visit is scheduled in the next 24 hours.',
      visit.property_id,visit.conversation_id,visit.id
    ) on conflict(notification_type,source_id) where source_id is not null do nothing;
    if found then inserted_count:=inserted_count+1; end if;
  end loop;
  for offer in
    select o.id,o.conversation_id,c.property_id
    from public.property_rent_offers o
    join public.conversations c on c.id=o.conversation_id
    where o.status='pending'
      and o.created_at<=now()-interval '24 hours'
      and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  loop
    insert into public.notifications(
      user_id,notification_type,title,body,property_id,conversation_id,source_id
    ) values(
      auth.uid(),'rent_offer_pending','Rent offer needs attention',
      'A rent offer has been pending for more than 24 hours.',
      offer.property_id,offer.conversation_id,offer.id
    ) on conflict(notification_type,source_id) where source_id is not null do nothing;
    if found then inserted_count:=inserted_count+1; end if;
  end loop;
  return inserted_count;
end;
$$;
revoke all on function public.roomie_create_reminder_notifications() from PUBLIC, anon, authenticated;
grant execute on function public.roomie_create_reminder_notifications() to authenticated;

create or replace function public.roomie_notify_welcome()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  insert into public.notifications(
    user_id,notification_type,title,body,source_id
  ) values(
    new.id,'welcome','Welcome to ROOMIE',
    'Welcome to ROOMIE. Complete your profile and explore homes and flatmates.',
    new.id
  );
  return new;
end;
$$;
revoke all on function public.roomie_notify_welcome() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_profile_welcome on public.profiles;
create trigger on_roomie_profile_welcome
after insert on public.profiles
for each row execute procedure public.roomie_notify_welcome();

create or replace function public.roomie_notify_profile_complete()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(nullif(trim(new.full_name),''),'')=''
    or coalesce(nullif(trim(new.location),''),'')=''
    or coalesce(nullif(trim(new.occupation),''),'')='' then
    return new;
  end if;
  if old.full_name is distinct from new.full_name
    or old.location is distinct from new.location
    or old.occupation is distinct from new.occupation
    or old.avatar_url is distinct from new.avatar_url
    or old.bio is distinct from new.bio then
    insert into public.notifications(
      user_id,notification_type,title,body,source_id
    ) values(
      new.id,'profile_complete','Profile complete',
      'Your ROOMIE profile is complete and ready for better matches.',
      new.id
    ) on conflict(notification_type,source_id) where source_id is not null do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.roomie_notify_profile_complete() from PUBLIC, anon, authenticated;
drop trigger if exists on_roomie_profile_complete on public.profiles;
create trigger on_roomie_profile_complete
after update of full_name,location,occupation,avatar_url,bio on public.profiles
for each row execute procedure public.roomie_notify_profile_complete();

create or replace function public.roomie_conversation_visits(p_conversation_id uuid)
returns table(
  id uuid,
  visit_at timestamptz,
  proposed_by uuid,
  parent_request_id uuid,
  status text,
  created_at timestamptz
) language sql security definer set search_path=''
as $$
  select v.id,v.visit_at,v.proposed_by,v.parent_request_id,v.status,v.created_at
  from public.property_visit_requests v
  join public.conversations c on c.id=v.conversation_id
  where v.conversation_id=p_conversation_id
    and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  order by v.created_at asc;
$$;

create or replace function public.roomie_propose_visit(p_conversation_id uuid,p_visit_at timestamptz)
returns uuid language plpgsql security definer set search_path=''
as $$
declare previous_request_id uuid; new_request_id uuid;
begin
  if p_visit_at is null or p_visit_at<=now() then
    raise exception 'Choose a future visit date and time.';
  end if;
  if not exists(
    select 1 from public.conversations c
    where c.id=p_conversation_id and c.property_id is not null
      and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  ) then
    raise exception 'Not authorized to schedule a visit in this conversation.';
  end if;
  if exists(
    select 1 from public.property_visit_requests v
    where v.conversation_id=p_conversation_id and v.proposed_by=auth.uid() and v.status='pending'
  ) then
    raise exception 'Your visit proposal is awaiting a response.';
  end if;
  update public.property_visit_requests
  set status='rescheduled',updated_at=now()
  where conversation_id=p_conversation_id and status='pending'
  returning id into previous_request_id;
  insert into public.property_visit_requests(conversation_id,proposed_by,parent_request_id,visit_at)
  values(p_conversation_id,auth.uid(),previous_request_id,p_visit_at)
  returning id into new_request_id;
  return new_request_id;
end;
$$;

create or replace function public.roomie_respond_visit(p_request_id uuid,p_decision text)
returns void language plpgsql security definer set search_path=''
as $$
declare request_conversation_id uuid; request_proposer uuid; proposed_time timestamptz;
begin
  if p_decision is null or p_decision not in ('confirmed','declined') then
    raise exception 'Decision must be confirmed or declined.';
  end if;
  select v.conversation_id,v.proposed_by,v.visit_at
    into request_conversation_id,request_proposer,proposed_time
  from public.property_visit_requests v
  where v.id=p_request_id and v.status='pending';
  if request_conversation_id is null or request_proposer=auth.uid()
    or proposed_time<=now()
    or not exists(
      select 1 from public.conversations c
      where c.id=request_conversation_id and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
    ) then
    raise exception 'Visit proposal expired, not found, or not authorized.';
  end if;
  update public.property_visit_requests
  set status=p_decision,updated_at=now()
  where id=p_request_id and status='pending';
end;
$$;

create or replace function public.roomie_conversation_rent_offers(p_conversation_id uuid)
returns table(
  id uuid,
  offered_rent numeric,
  created_by uuid,
  parent_offer_id uuid,
  status text,
  created_at timestamptz
) language sql security definer set search_path=''
as $$
  select o.id,o.offered_rent,o.created_by,o.parent_offer_id,o.status,o.created_at
  from public.property_rent_offers o
  join public.conversations c on c.id=o.conversation_id
  where o.conversation_id=p_conversation_id
    and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  order by o.created_at asc;
$$;

create or replace function public.roomie_create_rent_offer(p_conversation_id uuid,p_offered_rent numeric)
returns uuid language plpgsql security definer set search_path=''
as $$
declare pending_offer_id uuid; new_offer_id uuid;
begin
  if p_offered_rent is null or p_offered_rent<=0 then
    raise exception 'Offer amount must be greater than zero.';
  end if;
  if not exists(
    select 1 from public.conversations c
    where c.id=p_conversation_id and c.property_id is not null
      and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  ) then
    raise exception 'Not authorized to make an offer in this conversation.';
  end if;
  if exists(
    select 1 from public.property_rent_offers o
    where o.conversation_id=p_conversation_id and o.created_by=auth.uid() and o.status='pending'
  ) then
    raise exception 'Your rent offer is awaiting a response.';
  end if;
  update public.property_rent_offers
  set status='countered',updated_at=now()
  where conversation_id=p_conversation_id and status='pending'
  returning id into pending_offer_id;
  insert into public.property_rent_offers(conversation_id,created_by,parent_offer_id,offered_rent)
  values(p_conversation_id,auth.uid(),pending_offer_id,p_offered_rent)
  returning id into new_offer_id;
  return new_offer_id;
end;
$$;

create or replace function public.roomie_respond_rent_offer(p_offer_id uuid,p_decision text)
returns void language plpgsql security definer set search_path=''
as $$
declare offer_conversation_id uuid; offer_creator uuid;
begin
  if p_decision is null or p_decision not in ('accepted','rejected') then
    raise exception 'Decision must be accepted or rejected.';
  end if;
  select o.conversation_id,o.created_by into offer_conversation_id,offer_creator
  from public.property_rent_offers o
  where o.id=p_offer_id and o.status='pending';
  if offer_conversation_id is null or offer_creator=auth.uid()
    or not exists(
      select 1 from public.conversations c
      where c.id=offer_conversation_id and (c.participant_one=auth.uid() or c.participant_two=auth.uid())
    ) then
    raise exception 'Offer not found or not authorized to respond.';
  end if;
  update public.property_rent_offers
  set status=p_decision,updated_at=now()
  where id=p_offer_id and status='pending';
end;
$$;

revoke all on function public.roomie_mark_property_interest(uuid) from PUBLIC, anon;
revoke all on function public.roomie_owner_property_interests() from PUBLIC, anon;
revoke all on function public.roomie_update_property_interest_status(uuid,text) from PUBLIC, anon;
revoke all on function public.roomie_get_property_conversation(uuid,uuid) from PUBLIC, anon;
revoke all on function public.roomie_send_property_message(uuid,text) from PUBLIC, anon;
revoke all on function public.roomie_property_messages(uuid) from PUBLIC, anon;
revoke all on function public.roomie_property_conversations() from PUBLIC, anon;
revoke all on function public.roomie_mark_property_messages_read(uuid) from PUBLIC, anon;
revoke all on function public.roomie_conversation_rent_offers(uuid) from PUBLIC, anon;
revoke all on function public.roomie_create_rent_offer(uuid,numeric) from PUBLIC, anon;
revoke all on function public.roomie_respond_rent_offer(uuid,text) from PUBLIC, anon;
revoke all on function public.roomie_notify_visit_proposed() from PUBLIC, anon, authenticated;
revoke all on function public.roomie_notify_visit_response() from PUBLIC, anon, authenticated;
revoke all on function public.roomie_conversation_visits(uuid) from PUBLIC, anon;
revoke all on function public.roomie_propose_visit(uuid,timestamptz) from PUBLIC, anon;
revoke all on function public.roomie_respond_visit(uuid,text) from PUBLIC, anon;
grant execute on function public.roomie_mark_property_interest(uuid) to authenticated;
grant execute on function public.roomie_owner_property_interests() to authenticated;
grant execute on function public.roomie_update_property_interest_status(uuid,text) to authenticated;
grant execute on function public.roomie_get_property_conversation(uuid,uuid) to authenticated;
grant execute on function public.roomie_send_property_message(uuid,text) to authenticated;
grant execute on function public.roomie_property_messages(uuid) to authenticated;
grant execute on function public.roomie_property_conversations() to authenticated;
grant execute on function public.roomie_conversation_partner_profile(uuid) to authenticated;
grant execute on function public.roomie_mark_property_messages_read(uuid) to authenticated;
grant execute on function public.roomie_conversation_rent_offers(uuid) to authenticated;
grant execute on function public.roomie_create_rent_offer(uuid,numeric) to authenticated;
grant execute on function public.roomie_respond_rent_offer(uuid,text) to authenticated;
grant execute on function public.roomie_conversation_visits(uuid) to authenticated;
grant execute on function public.roomie_propose_visit(uuid,timestamptz) to authenticated;
grant execute on function public.roomie_respond_visit(uuid,text) to authenticated;

notify pgrst, 'reload schema';
