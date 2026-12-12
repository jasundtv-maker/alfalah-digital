begin;
create table alfalah_cash.telegram_delivery (
  entry_id uuid primary key references alfalah_cash.ledger(id),
  state text not null default 'pending'
    check (state in ('pending','sending','sent','rejected','uncertain')),
  updated_at timestamptz not null default now()
);
alter table alfalah_cash.telegram_delivery enable row level security;
revoke all on alfalah_cash.telegram_delivery from public, anon, authenticated;

create function alfalah_cash.queue_telegram() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into alfalah_cash.telegram_delivery (entry_id) values (new.id);
  return new;
end;
$$;
revoke all on function alfalah_cash.queue_telegram() from public, anon, authenticated;
create trigger queue_cash_telegram
after insert on alfalah_cash.ledger for each row when (new.created_by is not null)
execute function alfalah_cash.queue_telegram();

create function public.alfalah_telegram_claim(entry uuid, actor uuid) returns jsonb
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
  where entry_id=entry and state='pending';

  if not found then
    select case when state='sending' and updated_at < now() - interval '1 minute'
                then 'uncertain' else state end into delivery_state
    from alfalah_cash.telegram_delivery where entry_id=entry;
    return jsonb_build_object('state',coalesce(delivery_state,'unavailable'));
  end if;

  select sum(income - expense) into current_balance
  from alfalah_cash.ledger where account=item.account;
  return jsonb_build_object('state','claimed','account',item.account,'date',item.transaction_date,
    'description',item.description,'income',item.income,'expense',item.expense,'balance',current_balance);
end;
$$;

create function public.alfalah_telegram_finish(entry uuid, outcome text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if outcome not in ('sent','rejected','uncertain') then
    raise exception using errcode='22023', message='invalid_notification_state';
  end if;
  update alfalah_cash.telegram_delivery set state=outcome, updated_at=now()
  where entry_id=entry and state='sending';
end;
$$;
revoke all on function public.alfalah_telegram_claim(uuid,uuid), public.alfalah_telegram_finish(uuid,text)
  from public, anon, authenticated;
grant execute on function public.alfalah_telegram_claim(uuid,uuid), public.alfalah_telegram_finish(uuid,text)
  to service_role;
commit;
