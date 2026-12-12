begin;
create table alfalah_cash.telegram_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default true,
  masjid boolean not null default true,
  madrasah boolean not null default true,
  rajaban boolean not null default true,
  last_test_at timestamptz
);
insert into alfalah_cash.telegram_settings default values;
alter table alfalah_cash.telegram_settings enable row level security;
revoke all on table alfalah_cash.telegram_settings from public, anon, authenticated;

create function alfalah_cash.telegram_enabled(cash_account text) returns boolean
language sql stable set search_path = '' as $$
  select enabled and case cash_account when 'masjid' then masjid
    when 'madrasah' then madrasah when 'rajaban' then rajaban else false end
  from alfalah_cash.telegram_settings where singleton;
$$;
revoke all on function alfalah_cash.telegram_enabled(text) from public, anon, authenticated;

create or replace function alfalah_cash.queue_telegram() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if alfalah_cash.telegram_enabled(new.account) then
    insert into alfalah_cash.telegram_delivery (entry_id) values (new.id);
  end if;
  return new;
end;
$$;

create function public.alfalah_telegram_settings_read() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.alfalah_cash_admin_status();
  return (select jsonb_build_object('enabled', t.enabled, 'masjid',t.masjid,
    'madrasah',t.madrasah, 'rajaban',t.rajaban,
    'pending',(select count(*) from alfalah_cash.telegram_delivery d
      join alfalah_cash.ledger l on l.id=d.entry_id
      where l.created_by=auth.uid() and d.state='pending' and alfalah_cash.telegram_enabled(l.account)))
    from alfalah_cash.telegram_settings t where t.singleton);
end;
$$;

create function public.alfalah_telegram_settings_save(on_off boolean, mosque boolean, school boolean, phbi boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.alfalah_cash_admin_status();
  update alfalah_cash.telegram_settings set enabled=on_off,masjid=mosque,madrasah=school,rajaban=phbi where singleton;
end;
$$;

create function public.alfalah_telegram_pending(actor uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array(
    select d.entry_id from alfalah_cash.telegram_delivery d join alfalah_cash.ledger l on l.id=d.entry_id
    where l.created_by=actor and d.state='pending' and alfalah_cash.telegram_enabled(l.account)
      and exists (select 1 from auth.users where id=actor and raw_app_meta_data->>'alfalah_cash_admin'='true')
    order by d.updated_at,d.entry_id limit 5
  ),array[]::uuid[]);
$$;

create function public.alfalah_telegram_test_claim(actor uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update alfalah_cash.telegram_settings set last_test_at=now() where singleton
  and (last_test_at is null or last_test_at < now() - interval '1 minute')
  and exists (select 1 from auth.users where id=actor and raw_app_meta_data->>'alfalah_cash_admin'='true');
  return found;
end;
$$;

create or replace function public.alfalah_telegram_claim(entry uuid, actor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  item alfalah_cash.ledger%rowtype;
  delivery_state text;
  current_balance numeric;
begin
  select * into item from alfalah_cash.ledger where id = entry and created_by = actor;
  if not found or not exists (
    select 1 from auth.users where id=actor and raw_app_meta_data->>'alfalah_cash_admin'='true'
  ) then
    return jsonb_build_object('state','unavailable');
  end if;

  update alfalah_cash.telegram_delivery set state='sending', updated_at=now()
  where entry_id=entry and state='pending' and alfalah_cash.telegram_enabled(item.account);

  if not found then
    select case when state='sending' and updated_at < now() - interval '1 minute' then 'uncertain'
                when state='pending' then 'disabled' else state end into delivery_state
    from alfalah_cash.telegram_delivery where entry_id=entry;
    if not found and not alfalah_cash.telegram_enabled(item.account) then
      return jsonb_build_object('state','disabled');
    end if;
    return jsonb_build_object('state',coalesce(delivery_state,'unavailable'));
  end if;

  select sum(income - expense) into current_balance from alfalah_cash.ledger where account=item.account;
  return jsonb_build_object('state','claimed','account',item.account,'date',item.transaction_date,
    'description',item.description,'income',item.income,'expense',item.expense,'balance',current_balance);
end;
$$;

revoke all on function public.alfalah_telegram_settings_read(), public.alfalah_telegram_settings_save(boolean,boolean,boolean,boolean),
  public.alfalah_telegram_pending(uuid), public.alfalah_telegram_test_claim(uuid) from public, anon, authenticated;
grant execute on function public.alfalah_telegram_settings_read(), public.alfalah_telegram_settings_save(boolean,boolean,boolean,boolean) to authenticated;
grant execute on function public.alfalah_telegram_pending(uuid), public.alfalah_telegram_test_claim(uuid) to service_role;
commit;
