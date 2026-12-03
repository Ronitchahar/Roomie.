-- ROOMIE flatmate-to-flatmate chat support and conversation de-duplication.
begin;

alter table public.conversations
  add column if not exists property_id uuid references public.properties(id) on delete set null;

-- One direct conversation per unordered pair. Property conversations remain keyed separately.
create unique index if not exists conversations_direct_pair_unique_idx
  on public.conversations (least(participant_one, participant_two), greatest(participant_one, participant_two))
  where property_id is null;

create or replace function public.roomie_get_or_create_flatmate_conversation(p_participant_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  conversation_id uuid;
begin
  if p_participant_id is null or p_participant_id = auth.uid() then
    raise exception 'Invalid flatmate participant.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id=auth.uid()
      and p.role in ('flat_seeker','flatmate','flat_finder')
  ) then
    raise exception 'Flatmate chat is available only to flat finder accounts.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id=p_participant_id
      and p.role in ('flat_seeker','flatmate','flat_finder')
  ) then
    raise exception 'Participant is not eligible for flatmate chat.';
  end if;

  select c.id into conversation_id
  from public.conversations c
  where c.property_id is null
    and ((c.participant_one=auth.uid() and c.participant_two=p_participant_id)
      or (c.participant_two=auth.uid() and c.participant_one=p_participant_id))
  limit 1;

  if conversation_id is null then
    begin
      insert into public.conversations(participant_one,participant_two,property_id)
      values(auth.uid(),p_participant_id,null)
      returning id into conversation_id;
    exception
      when unique_violation then
        select c.id into conversation_id
        from public.conversations c
        where c.property_id is null
          and ((c.participant_one=auth.uid() and c.participant_two=p_participant_id)
            or (c.participant_two=auth.uid() and c.participant_one=p_participant_id))
        limit 1;
    end;
  end if;
  return conversation_id;
end;
$$;
revoke all on function public.roomie_get_or_create_flatmate_conversation(uuid) from PUBLIC, anon;
grant execute on function public.roomie_get_or_create_flatmate_conversation(uuid) to authenticated;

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
  select c.id,c.property_id,
         coalesce(p.title,'Flatmate chat'),
         case when c.participant_one=auth.uid() then c.participant_two else c.participant_one end,
         coalesce(pf.full_name,'ROOMIE member'),
         pf.avatar_url,
         latest_message.content,
         coalesce(latest_message.created_at,c.created_at),
         (select count(*) from public.messages m
          where m.conversation_id=c.id and m.sender_id<>auth.uid() and m.read_at is null)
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
  where (c.participant_one=auth.uid() or c.participant_two=auth.uid())
  order by 8 desc;
$$;
revoke all on function public.roomie_property_conversations() from PUBLIC, anon;
grant execute on function public.roomie_property_conversations() to authenticated;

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
  select other_profile.id,other_profile.full_name,other_profile.avatar_url,other_profile.bio,
    other_profile.role,other_profile.location,other_profile.occupation,other_profile.occupation_type,
    other_profile.budget,
    case when other_profile.role in ('flat_seeker','flatmate','flat_finder')
      then other_profile.preferences else null end,
    c.property_id,p.title,p.location,p.property_type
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
  where c.id=new.conversation_id;
  if recipient_id is not null then
    select p.full_name,p.avatar_url into actor_name_value,actor_avatar_value
    from public.profiles p where p.id=new.sender_id;
    insert into public.notifications(
      user_id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,conversation_id,source_id
    )
    select recipient_id,new.sender_id,actor_name_value,actor_avatar_value,'new_message',
      case when c.property_id is null then 'New flatmate message'
           else 'New message about ' || coalesce(listing_title,'your property') end,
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

notify pgrst, 'reload schema';
commit;