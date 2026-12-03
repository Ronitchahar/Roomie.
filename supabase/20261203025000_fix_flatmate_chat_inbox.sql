begin;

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
  select c.id,
         c.property_id,
         coalesce(p.title, 'Flatmate chat'),
         case when c.participant_one=auth.uid() then c.participant_two else c.participant_one end,
         coalesce(pf.full_name, 'ROOMIE member'),
         pf.avatar_url,
         latest_message.content,
         coalesce(latest_message.created_at, c.created_at),
         (
           select count(*)
           from public.messages m
           where m.conversation_id=c.id
             and m.sender_id<>auth.uid()
             and m.read_at is null
         )
  from public.conversations c
  left join public.properties p on p.id=c.property_id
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
  where c.participant_one=auth.uid() or c.participant_two=auth.uid()
  order by 8 desc;
$$;
revoke all on function public.roomie_property_conversations() from PUBLIC, anon;
grant execute on function public.roomie_property_conversations() to authenticated;

drop function if exists public.roomie_conversation_partner_profile(uuid);
create or replace function public.roomie_conversation_partner_profile(p_conversation_id uuid)
returns table(
  participant_id uuid,
  full_name text,
  avatar_url text,
  bio text,
  role text,
  location text,
  occupation text,
  occupation_type text,
  budget numeric,
  preferences jsonb,
  property_id uuid,
  property_title text,
  property_location text,
  property_type text
) language sql security definer set search_path=''
as $$
  select other_profile.id,
         other_profile.full_name,
         other_profile.avatar_url,
         other_profile.bio,
         other_profile.role,
         other_profile.location,
         other_profile.occupation,
         other_profile.occupation_type,
         other_profile.budget,
         case
           when other_profile.role in ('flat_seeker','flatmate','flat_finder')
             then other_profile.preferences
           else null
         end,
         c.property_id,
         p.title,
         p.location,
         p.property_type
  from public.conversations c
  left join public.properties p on p.id=c.property_id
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

notify pgrst, 'reload schema';
commit;
