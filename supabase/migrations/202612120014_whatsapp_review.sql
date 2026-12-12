begin;
alter table alfalah_whatsapp.settings add column owner_approved boolean not null default false;
alter table alfalah_whatsapp.settings add column verified_at timestamptz;
alter table alfalah_whatsapp.queue add column finished_at timestamptz;

create or replace function public.alfalah_whatsapp_toggle(enabled_now boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.alfalah_cash_admin_status();
  update alfalah_whatsapp.settings set enabled=enabled_now where singleton
    and (not enabled_now or (owner_approved and verified_at is not null and sender is not null));
  if not found then raise exception using errcode='55000',message='whatsapp_not_approved'; end if;
end;
$$;

create or replace function public.alfalah_whatsapp_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform public.alfalah_cash_admin_status();
  return (select jsonb_build_object('enabled',enabled,'sender',sender,'approved',owner_approved,
    'verified',verified_at is not null,
    'counts',coalesce((select jsonb_object_agg(state,total)
      from (select state,count(*) as total from alfalah_whatsapp.queue group by state) q),'{}'::jsonb))
    from alfalah_whatsapp.settings where singleton);
end;
$$;

create function public.alfalah_whatsapp_review()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform public.alfalah_cash_admin_status();
  return jsonb_build_object(
    'recipients',coalesce((select jsonb_agg(r order by r.name,r.phone) from (
      select min(j->>'name') as name,j->>'phone' as phone
      from alfalah_content.documents d cross join lateral jsonb_array_elements(d.entries) j
      where d.section='jamaah' and j->>'active'='Ya' and j->>'phone' ~ '^62[0-9]{8,13}$'
      group by j->>'phone') r),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(h order by h.created_at desc) from (
      select campaign,min(created_at) as created_at,count(*) as total,
        count(*) filter(where state='pending') as pending,
        count(*) filter(where state='accepted') as accepted,
        count(*) filter(where state not in ('pending','accepted')) as needs_review
      from alfalah_whatsapp.queue group by campaign order by min(created_at) desc limit 30
    ) h),'[]'::jsonb));
end;
$$;

create function public.alfalah_whatsapp_enqueue_selected(campaign_id uuid, body text, recipients text[])
returns integer language plpgsql security definer set search_path='' as $$
declare total integer;
begin
  perform public.alfalah_cash_admin_status();
  if campaign_id is null or body is null or char_length(btrim(body)) not between 1 and 2000
    or coalesce(cardinality(recipients),0) not between 1 and 1000 then
    raise exception using errcode='22023',message='invalid_campaign';
  end if;
  perform 1 from alfalah_whatsapp.settings where singleton for update;
  select count(*) into total from alfalah_whatsapp.queue where campaign=campaign_id;
  if total>0 then return total; end if;
  if exists (select 1 from alfalah_whatsapp.queue where state in ('pending','processing')) then
    raise exception using errcode='55000',message='active_campaign';
  end if;
  insert into alfalah_whatsapp.queue(campaign,phone,message)
  select distinct campaign_id,j->>'phone',btrim(body)
  from alfalah_content.documents d cross join lateral jsonb_array_elements(d.entries) j
  where d.section='jamaah' and j->>'active'='Ya' and j->>'phone' ~ '^62[0-9]{8,13}$'
    and j->>'phone'=any(recipients)
    and not exists (select 1 from alfalah_whatsapp.queue q where q.phone=j->>'phone'
      and q.message=btrim(body) and q.created_at>now()-interval '24 hours'
      and q.state in ('pending','processing','accepted','uncertain'));
  get diagnostics total=row_count;
  return total;
end;
$$;

create or replace function public.alfalah_whatsapp_claim()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item alfalah_whatsapp.queue%rowtype;
begin
  perform 1 from alfalah_whatsapp.settings where singleton and enabled and owner_approved and verified_at is not null and next_at<=clock_timestamp() for update;
  if not found then return null; end if;
  select * into item from alfalah_whatsapp.queue where state='pending' and not exists (select 1 from alfalah_whatsapp.queue where state='processing') order by id limit 1 for update;
  if not found then return null; end if;
  update alfalah_whatsapp.queue set state='processing' where id=item.id;
  update alfalah_whatsapp.settings set next_at=clock_timestamp()+interval '5 minutes' where singleton;
  return jsonb_build_object('id',item.id,'phone',item.phone,'message',item.message);
end;
$$;

create or replace function public.alfalah_whatsapp_finish(queue_id bigint, outcome text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform 1 from alfalah_whatsapp.settings where singleton for update;
  update alfalah_whatsapp.queue set state=outcome,finished_at=clock_timestamp()
    where id=queue_id and state='processing' and outcome in ('accepted','rejected','uncertain');
  if found then update alfalah_whatsapp.settings
    set next_at=greatest(next_at,clock_timestamp()+interval '5 minutes') where singleton; end if;
end;
$$;

revoke all on function public.alfalah_whatsapp_review(), public.alfalah_whatsapp_enqueue_selected(uuid,text,text[]) from public, anon, authenticated;
grant execute on function public.alfalah_whatsapp_review(), public.alfalah_whatsapp_enqueue_selected(uuid,text,text[]) to authenticated;
create function public.alfalah_whatsapp_verify_device(device_number text, connected boolean)
returns boolean language sql security definer set search_path='' as $$
  update alfalah_whatsapp.settings
     set verified_at=case when connected and sender=device_number then clock_timestamp() else null end
   where singleton returning verified_at is not null
$$;
revoke all on function public.alfalah_whatsapp_verify_device(text,boolean) from public, anon, authenticated;
grant execute on function public.alfalah_whatsapp_verify_device(text,boolean) to service_role;
commit;
