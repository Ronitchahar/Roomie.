-- Add server-side validation for values accepted through direct PostgREST writes.
-- NOT VALID preserves legacy rows while enforcing every new insert/update.
begin;

alter table public.properties
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;
alter table public.flatmate_preferences
  add column if not exists preferred_localities text[] not null default '{}';

create or replace function public.roomie_valid_profile_preferences(p_preferences jsonb)
returns boolean
language plpgsql
immutable
set search_path=''
as $$
declare preference_value jsonb;
begin
  if pg_catalog.jsonb_typeof(p_preferences) is distinct from 'object' then
    return false;
  end if;

  if p_preferences ? 'lifestyle' then
    if pg_catalog.jsonb_typeof(p_preferences->'lifestyle') is distinct from 'array'
    then
      return false;
    end if;
    if pg_catalog.jsonb_array_length(p_preferences->'lifestyle') > 6 then
      return false;
    end if;
    for preference_value in
      select pg_catalog.jsonb_array_elements(p_preferences->'lifestyle')
    loop
      if pg_catalog.jsonb_typeof(preference_value) is distinct from 'string'
        or (preference_value #>> '{}') not in (
          'Quiet weeknights','Pet-friendly','Shared cooking','Early riser','Social weekends','Weekend hikes'
        ) then
        return false;
      end if;
    end loop;
  end if;

  if p_preferences ? 'foodPreference' and (
    pg_catalog.jsonb_typeof(p_preferences->'foodPreference') is distinct from 'string'
    or p_preferences->>'foodPreference' not in ('any','vegetarian','vegan','non-vegetarian')
  ) then
    return false;
  end if;
  if p_preferences ? 'socialStyle' and (
    pg_catalog.jsonb_typeof(p_preferences->'socialStyle') is distinct from 'string'
    or p_preferences->>'socialStyle' not in ('any','quiet','social')
  ) then
    return false;
  end if;
  if p_preferences ? 'guests' and (
    pg_catalog.jsonb_typeof(p_preferences->'guests') is distinct from 'string'
    or p_preferences->>'guests' not in ('any','rare','occasional','frequent')
  ) then
    return false;
  end if;
  if p_preferences ? 'workFromHome' and (
    pg_catalog.jsonb_typeof(p_preferences->'workFromHome') is distinct from 'string'
    or p_preferences->>'workFromHome' not in ('any','hybrid','full-time','office')
  ) then
    return false;
  end if;
  return true;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_full_name_validation_check') then
    alter table public.profiles add constraint profiles_full_name_validation_check
      check (full_name = '' or (length(btrim(full_name)) between 2 and 80 and full_name !~ '[[:cntrl:]]')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_bio_length_check') then
    alter table public.profiles add constraint profiles_bio_length_check check (length(bio) <= 400) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_location_length_check') then
    alter table public.profiles add constraint profiles_location_length_check check (length(location) <= 100) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_occupation_length_check') then
    alter table public.profiles add constraint profiles_occupation_length_check check (length(occupation) <= 100) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_company_length_check') then
    alter table public.profiles add constraint profiles_company_length_check check (length(company) <= 100) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_occupation_type_check') then
    alter table public.profiles add constraint profiles_occupation_type_check check (occupation_type in ('any','student','working')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_work_status_check') then
    alter table public.profiles add constraint profiles_work_status_check
      check (work_status in ('','working','student','self_employed','freelancer','not_working','other')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_work_routine_check') then
    alter table public.profiles add constraint profiles_work_routine_check
      check (work_routine in ('','onsite','hybrid','remote','shift_based','flexible')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_preferences_object_check') then
    alter table public.profiles add constraint profiles_preferences_object_check check (public.roomie_valid_profile_preferences(preferences)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_show_age_requires_age_check') then
    alter table public.profiles add constraint profiles_show_age_requires_age_check check (not show_age or age is not null) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_show_gender_requires_gender_check') then
    alter table public.profiles add constraint profiles_show_gender_requires_gender_check check (not show_gender or gender is not null) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_budget_nonnegative_check') then
    alter table public.profiles add constraint profiles_budget_nonnegative_check check (budget >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_budget_whole_check') then
    alter table public.profiles add constraint profiles_budget_whole_check check (budget = trunc(budget)) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_title_length_check') then
    alter table public.properties add constraint properties_title_length_check check (length(btrim(title)) between 1 and 70) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_location_length_check') then
    alter table public.properties add constraint properties_location_length_check check (length(btrim(location)) between 1 and 100) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_description_length_check') then
    alter table public.properties add constraint properties_description_length_check check (length(btrim(description)) between 1 and 500) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_type_check') then
    alter table public.properties add constraint properties_type_check check (property_type in ('Room','Apartment','Studio','House')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_monthly_rent_check') then
    alter table public.properties add constraint properties_monthly_rent_check check (monthly_rent > 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_monthly_rent_whole_check') then
    alter table public.properties add constraint properties_monthly_rent_whole_check check (monthly_rent = trunc(monthly_rent)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_deposit_check') then
    alter table public.properties add constraint properties_deposit_check check (deposit >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_deposit_whole_check') then
    alter table public.properties add constraint properties_deposit_whole_check check (deposit = trunc(deposit)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_bedrooms_check') then
    alter table public.properties add constraint properties_bedrooms_check check (bedrooms >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_amenities_check') then
    alter table public.properties add constraint properties_amenities_check
      check (
        cardinality(amenities) <= 7
        and array_position(amenities, null::text) is null
        and amenities <@ array['Furnished','Wi-Fi','Laundry','Parking','Air conditioning','Balcony','Pet friendly']::text[]
      ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_house_rules_check') then
    alter table public.properties add constraint properties_house_rules_check
      check (
        cardinality(house_rules) <= 20
        and array_position(house_rules, null::text) is null
        and length(array_to_string(house_rules, '')) <= 2000
      ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_image_urls_check') then
    alter table public.properties add constraint properties_image_urls_check
      check (
        cardinality(image_urls) <= 8
        and array_position(image_urls, null::text) is null
        and length(array_to_string(image_urls, '')) <= 16384
      ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.properties'::regclass and conname='properties_coordinates_check') then
    alter table public.properties add constraint properties_coordinates_check
      check (
        (latitude is null and longitude is null)
        or (
          latitude is not null and longitude is not null
          and latitude between -90 and 90
          and longitude between -180 and 180
        )
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_budget_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_budget_check check (budget in ('any','under-9000','9001-12000','over-12000')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_location_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_location_check check (length(location) <= 100) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_occupation_type_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_occupation_type_check check (occupation_type in ('any','student','working')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_smoking_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_smoking_check check (smoking in ('any','non-smoker','smoker')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_alcohol_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_alcohol_check check (alcohol in ('any','no-alcohol','occasional','regular')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_pet_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_pet_check check (pet_preference in ('any','pet-friendly','no-pets')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_sleep_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_sleep_check check (sleep_schedule in ('any','early-riser','night-owl')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_quiet_hours_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_quiet_hours_check check (quiet_hours in ('any','after-10pm','after-11pm','flexible')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_cleanliness_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_cleanliness_check check (cleanliness in ('any','tidy','relaxed')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_lifestyle_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_lifestyle_check
      check (
        cardinality(lifestyle) <= 6
        and array_position(lifestyle, null::text) is null
        and lifestyle <@ array['Quiet weeknights','Pet-friendly','Shared cooking','Early riser','Social weekends','Weekend hikes']::text[]
      ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.flatmate_preferences'::regclass and conname='flatmate_preferences_localities_check') then
    alter table public.flatmate_preferences add constraint flatmate_preferences_localities_check
      check (
        cardinality(preferred_localities) <= 20
        and array_position(preferred_localities, null::text) is null
        and length(array_to_string(preferred_localities, '')) <= 500
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conrelid='public.messages'::regclass and conname='messages_content_validation_check') then
    alter table public.messages add constraint messages_content_validation_check
      check (length(btrim(content)) between 1 and 2000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.property_rent_offers'::regclass and conname='property_rent_offers_whole_amount_check') then
    alter table public.property_rent_offers add constraint property_rent_offers_whole_amount_check
      check (offered_rent = trunc(offered_rent)) not valid;
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
