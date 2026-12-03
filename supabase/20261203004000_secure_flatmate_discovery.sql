begin;

revoke all on public.roomie_discoverable_profiles from PUBLIC, anon, authenticated;

create or replace function public.roomie_discover_flatmates(
  p_offset integer default 0,
  p_limit integer default 50
)
returns table (
  id uuid,
  full_name text,
  avatar_url text,
  bio text,
  role text,
  location text,
  occupation text,
  occupation_type text,
  budget numeric,
  age smallint,
  gender text,
  work_status text,
  work_routine text,
  company text,
  lifestyle text[],
  compatibility_score integer
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required for flatmate discovery.'
      using errcode = '28000';
  end if;

  if p_offset is null or p_offset < 0 or p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Flatmate discovery pagination values are invalid.'
      using errcode = '22023';
  end if;

  return query
  with viewer_preferences as (
    select
      fp.budget,
      fp.occupation_type,
      fp.smoking,
      fp.alcohol,
      fp.pet_preference,
      fp.sleep_schedule,
      fp.quiet_hours,
      fp.cleanliness,
      array(
        select distinct lower(btrim(location_value))
        from unnest(array_cat(array[fp.location], coalesce(fp.preferred_localities, '{}'::text[]))) as locations(location_value)
        where location_value is not null and btrim(location_value) <> ''
      ) as normalized_locations,
      array(
        select distinct lower(btrim(lifestyle_value))
        from unnest(coalesce(fp.lifestyle, '{}'::text[])) as lifestyles(lifestyle_value)
        where btrim(lifestyle_value) <> ''
      ) as normalized_lifestyle,
      case fp.budget
        when 'under-9000' then numrange(null::numeric, 9000::numeric, '[]')
        when '9001-12000' then numrange(9000::numeric, 12000::numeric, '(]')
        when 'over-12000' then numrange(12000::numeric, null::numeric, '()')
        else null::numrange
      end as budget_range
    from public.flatmate_preferences fp
    where fp.user_id = auth.uid()
  ),
  candidates as (
    select
      p.id,
      p.full_name,
      p.avatar_url,
      p.bio,
      p.role,
      p.location,
      p.occupation,
      p.occupation_type,
      p.budget,
      nullif(to_jsonb(p) ->> 'age', '')::smallint as age,
      to_jsonb(p) ->> 'gender' as gender,
      coalesce(to_jsonb(p) ->> 'work_status', '') as work_status,
      coalesce(to_jsonb(p) ->> 'work_routine', '') as work_routine,
      coalesce(to_jsonb(p) ->> 'company', '') as company,
      case when jsonb_typeof(p.preferences -> 'lifestyle') = 'array'
        then array(
          select distinct btrim(lifestyle_value)
          from jsonb_array_elements_text(p.preferences -> 'lifestyle') as lifestyles(lifestyle_value)
          where btrim(lifestyle_value) <> ''
        )
        else '{}'::text[]
      end as lifestyle,
      cp.occupation_type as preference_occupation_type,
      cp.smoking as preference_smoking,
      cp.alcohol as preference_alcohol,
      cp.pet_preference,
      cp.sleep_schedule,
      cp.quiet_hours,
      cp.cleanliness,
      array(
        select distinct lower(btrim(location_value))
        from unnest(array_cat(array[cp.location], coalesce(cp.preferred_localities, '{}'::text[]))) as locations(location_value)
        where location_value is not null and btrim(location_value) <> ''
      ) as normalized_locations,
      array(
        select distinct lower(btrim(lifestyle_value))
        from unnest(coalesce(cp.lifestyle, '{}'::text[])) as lifestyles(lifestyle_value)
        where btrim(lifestyle_value) <> ''
      ) as normalized_lifestyle,
      case cp.budget
        when 'under-9000' then numrange(null::numeric, 9000::numeric, '[]')
        when '9001-12000' then numrange(9000::numeric, 12000::numeric, '(]')
        when 'over-12000' then numrange(12000::numeric, null::numeric, '()')
        else null::numrange
      end as preference_budget_range
    from public.roomie_discoverable_profiles p
    left join public.flatmate_preferences cp on cp.user_id = p.id
    where p.id <> auth.uid()
  ),
  comparisons as (
    select
      c.*,
      (
        case when v.budget_range is not null and c.preference_budget_range is not null
          then case when v.budget_range && c.preference_budget_range then 1 else 0 end
          else 0 end
        + case when cardinality(v.normalized_locations) > 0 and cardinality(c.normalized_locations) > 0
          then case when v.normalized_locations && c.normalized_locations then 1 else 0 end
          else 0 end
        + case when v.occupation_type is not null and v.occupation_type <> 'any'
          and c.preference_occupation_type is not null and c.preference_occupation_type <> 'any'
          then case when v.occupation_type = c.preference_occupation_type then 1 else 0 end
          else 0 end
        + case when v.smoking is not null and v.smoking <> 'any'
          and c.preference_smoking is not null and c.preference_smoking <> 'any'
          then case when v.smoking = c.preference_smoking then 1 else 0 end
          else 0 end
        + case when v.alcohol is not null and v.alcohol <> 'any'
          and c.preference_alcohol is not null and c.preference_alcohol <> 'any'
          then case when v.alcohol = c.preference_alcohol then 1 else 0 end
          else 0 end
        + case when v.pet_preference is not null and v.pet_preference <> 'any'
          and c.pet_preference is not null and c.pet_preference <> 'any'
          then case when v.pet_preference = c.pet_preference then 1 else 0 end
          else 0 end
        + case when v.sleep_schedule is not null and v.sleep_schedule <> 'any'
          and c.sleep_schedule is not null and c.sleep_schedule <> 'any'
          then case when v.sleep_schedule = c.sleep_schedule then 1 else 0 end
          else 0 end
        + case when v.quiet_hours is not null and v.quiet_hours <> 'any'
          and c.quiet_hours is not null and c.quiet_hours <> 'any'
          then case when v.quiet_hours = c.quiet_hours then 1 else 0 end
          else 0 end
        + case when v.cleanliness is not null and v.cleanliness <> 'any'
          and c.cleanliness is not null and c.cleanliness <> 'any'
          then case when v.cleanliness = c.cleanliness then 1 else 0 end
          else 0 end
        + case when cardinality(v.normalized_lifestyle) > 0 and cardinality(c.normalized_lifestyle) > 0
          then case when v.normalized_lifestyle && c.normalized_lifestyle then 1 else 0 end
          else 0 end
      )::numeric as matched_attributes,
      (
        case when v.budget_range is not null and c.preference_budget_range is not null then 1 else 0 end
        + case when cardinality(v.normalized_locations) > 0 and cardinality(c.normalized_locations) > 0 then 1 else 0 end
        + case when v.occupation_type is not null and v.occupation_type <> 'any'
          and c.preference_occupation_type is not null and c.preference_occupation_type <> 'any' then 1 else 0 end
        + case when v.smoking is not null and v.smoking <> 'any'
          and c.preference_smoking is not null and c.preference_smoking <> 'any' then 1 else 0 end
        + case when v.alcohol is not null and v.alcohol <> 'any'
          and c.preference_alcohol is not null and c.preference_alcohol <> 'any' then 1 else 0 end
        + case when v.pet_preference is not null and v.pet_preference <> 'any'
          and c.pet_preference is not null and c.pet_preference <> 'any' then 1 else 0 end
        + case when v.sleep_schedule is not null and v.sleep_schedule <> 'any'
          and c.sleep_schedule is not null and c.sleep_schedule <> 'any' then 1 else 0 end
        + case when v.quiet_hours is not null and v.quiet_hours <> 'any'
          and c.quiet_hours is not null and c.quiet_hours <> 'any' then 1 else 0 end
        + case when v.cleanliness is not null and v.cleanliness <> 'any'
          and c.cleanliness is not null and c.cleanliness <> 'any' then 1 else 0 end
        + case when cardinality(v.normalized_lifestyle) > 0 and cardinality(c.normalized_lifestyle) > 0 then 1 else 0 end
      ) as comparable_attributes
    from candidates c
    left join viewer_preferences v on true
  ),
  scored as (
    select
      comparisons.*,
      case when comparable_attributes = 0 then 0
        else round(matched_attributes * 100 / comparable_attributes)::integer
      end as compatibility_score
    from comparisons
  )
  select
    scored.id,
    scored.full_name,
    scored.avatar_url,
    scored.bio,
    scored.role,
    scored.location,
    scored.occupation,
    scored.occupation_type,
    scored.budget,
    scored.age,
    scored.gender,
    scored.work_status,
    scored.work_routine,
    scored.company,
    scored.lifestyle,
    scored.compatibility_score
  from scored
  order by scored.compatibility_score desc, scored.id asc
  offset p_offset
  limit p_limit;
end;
$function$;

revoke all on function public.roomie_discover_flatmates(integer, integer) from PUBLIC, anon, authenticated;
grant execute on function public.roomie_discover_flatmates(integer, integer) to authenticated;

commit;
