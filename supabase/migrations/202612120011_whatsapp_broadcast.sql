begin;
create schema alfalah_whatsapp;
revoke all on schema alfalah_whatsapp from public, anon, authenticated;

create table alfalah_whatsapp.settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  sender text check (sender ~ '^62[0-9]{8,13}$'),
  next_at timestamptz not null default '-infinity'
);
insert into alfalah_whatsapp.settings default values;

create table alfalah_whatsapp.queue (
  id bigint generated always as identity primary key,
  campaign uuid not null,
  phone text not null check (phone ~ '^62[0-9]{8,13}$'),
  message text not null check (char_length(message) between 1 and 2000),
  state text not null default 'pending' check (state in ('pending','processing','accepted','rejected','uncertain')),
  created_at timestamptz not null default now(),
  unique(campaign,phone)
);
create index alfalah_whatsapp_pending on alfalah_whatsapp.queue (id) where state='pending';
alter table alfalah_whatsapp.settings enable row level security;
alter table alfalah_whatsapp.queue enable row level security;
revoke all on all tables in schema alfalah_whatsapp from public, anon, authenticated;

create function public.alfalah_whatsapp_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.alfalah_cash_admin_status();
  return (select jsonb_build_object('enabled',enabled,'sender',sender,
    'counts',coalesce((select jsonb_object_agg(state,total)
      from (select state,count(*) as total from alfalah_whatsapp.queue group by state) q),'{}'::jsonb))
    from alfalah_whatsapp.settings where singleton);
end;
$$;

create function public.alfalah_whatsapp_toggle(enabled_now boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.alfalah_cash_admin_status();
  update alfalah_whatsapp.settings set enabled=enabled_now where singleton and (not enabled_now or sender is not null);
  if not found then
    raise exception using errcode='55000', message='sender_not_configured';
  end if;
end;
$$;

create function public.alfalah_whatsapp_enqueue(campaign_id uuid, body text)
returns integer language plpgsql security definer set search_path = '' as $$
declare total integer;
begin
  perform public.alfalah_cash_admin_status();
  if campaign_id is null or body is null or char_length(btrim(body)) not between 1 and 2000 then
    raise exception using errcode='22023', message='invalid_campaign';
  end if;
  perform 1 from alfalah_whatsapp.settings where singleton for update;
  if not exists (select 1 from alfalah_whatsapp.queue where campaign=campaign_id) then
    if exists (select 1 from alfalah_whatsapp.queue where state in ('pending','processing')) then
      raise exception using errcode='55000', message='active_campaign';
    end if;
    insert into alfalah_whatsapp.queue(campaign,phone,message)
    select distinct campaign_id, item->>'phone', btrim(body)
    from alfalah_content.documents d cross join lateral jsonb_array_elements(d.entries) item
    where d.section='jamaah' and item->>'active'='Ya' and item->>'phone' ~ '^62[0-9]{8,13}$';
  end if;
  select count(*) into total from alfalah_whatsapp.queue where campaign=campaign_id;
  return total;
end;
$$;

create function public.alfalah_whatsapp_claim()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item alfalah_whatsapp.queue%rowtype;
begin
  perform 1 from alfalah_whatsapp.settings where singleton and enabled and next_at<=clock_timestamp() for update;
  if not found then return null; end if;
  select * into item from alfalah_whatsapp.queue where state='pending' order by id limit 1 for update;
  if not found then return null; end if;
  update alfalah_whatsapp.queue set state='processing' where id=item.id;
  update alfalah_whatsapp.settings set next_at=clock_timestamp()+interval '5 minutes' where singleton;
  return jsonb_build_object('id',item.id,'phone',item.phone,'message',item.message);
end;
$$;

create function public.alfalah_whatsapp_finish(queue_id bigint, outcome text)
returns void language sql security definer set search_path = '' as $$
  update alfalah_whatsapp.queue set state=outcome
  where id=queue_id and state='processing' and outcome in ('accepted','rejected','uncertain');
$$;

revoke all on function public.alfalah_whatsapp_status(), public.alfalah_whatsapp_toggle(boolean),
  public.alfalah_whatsapp_enqueue(uuid,text), public.alfalah_whatsapp_claim(),
  public.alfalah_whatsapp_finish(bigint,text) from public, anon, authenticated;
grant execute on function public.alfalah_whatsapp_status(), public.alfalah_whatsapp_toggle(boolean),
  public.alfalah_whatsapp_enqueue(uuid,text) to authenticated;
grant execute on function public.alfalah_whatsapp_claim(), public.alfalah_whatsapp_finish(bigint,text) to service_role;
commit;
