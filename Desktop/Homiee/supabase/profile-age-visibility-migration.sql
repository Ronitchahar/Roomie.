begin;

alter table public.profiles add column if not exists age smallint;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists show_age boolean not null default false;
alter table public.profiles add column if not exists show_gender boolean not null default false;
alter table public.profiles add column if not exists profile_visibility text not null default 'everyone';
alter table public.profiles add column if not exists work_status text not null default '';
alter table public.profiles add column if not exists work_routine text not null default '';
alter table public.profiles add column if not exists company text not null default '';
alter table public.flatmate_preferences
  add column if not exists preferred_localities text[] not null default '{}';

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
end;
$$;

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
revoke all on public.roomie_discoverable_profiles from PUBLIC, anon, authenticated;
grant select on public.roomie_discoverable_profiles to authenticated;

grant select(age,gender,show_age,show_gender,profile_visibility,work_status,work_routine,company) on public.profiles to authenticated;
grant update(age,gender,show_age,show_gender,profile_visibility,work_status,work_routine,company) on public.profiles to authenticated;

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

create or replace function public.roomie_notify_property_match()
returns trigger language plpgsql security definer set search_path=''
as $$
declare preference record;
begin
  if new.is_available is distinct from true then return new; end if;
  for preference in
    select f.user_id,f.location,f.preferred_localities,f.budget
    from public.flatmate_preferences f
    where f.user_id<>new.owner_id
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

notify pgrst, 'reload schema';
commit;
