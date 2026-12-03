-- Adds the two-change profile-name limit without altering existing profile values.
-- Null counters (if any) are initialized to zero; other values are preserved.
begin;

alter table public.profiles
  add column if not exists name_changes_used smallint not null default 0;
update public.profiles
set name_changes_used=0
where name_changes_used is null;
alter table public.profiles
  alter column name_changes_used set default 0,
  alter column name_changes_used set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.profiles'::regclass
      and conname='profiles_name_changes_used_check'
  ) then
    alter table public.profiles
      add constraint profiles_name_changes_used_check
      check (name_changes_used between 0 and 2);
  end if;
end;
$$;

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

notify pgrst, 'reload schema';
commit;
