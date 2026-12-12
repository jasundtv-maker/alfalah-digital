begin;

create schema if not exists alfalah_cash;
revoke all on schema alfalah_cash from public, anon, authenticated;

create table alfalah_cash.ledger (
  id uuid primary key,
  account text not null check (account in ('masjid', 'madrasah', 'rajaban')),
  transaction_date date not null,
  description text not null check (char_length(btrim(description)) between 1 and 500),
  income bigint not null check (income between 0 and 999999999999),
  expense bigint not null check (expense between 0 and 999999999999),
  check (income > 0 or expense > 0),
  category text,
  legacy_operator text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table alfalah_cash.ledger enable row level security;
revoke all on table alfalah_cash.ledger from public, anon, authenticated;

create table alfalah_cash.settings (
  singleton boolean primary key default true check (singleton),
  reconciled_at timestamptz
);
insert into alfalah_cash.settings (singleton) values (true);
alter table alfalah_cash.settings enable row level security;
revoke all on table alfalah_cash.settings from public, anon, authenticated;

create function public.alfalah_cash_balances()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when reconciled_at is null then null else
    (select jsonb_agg(coalesce(amount, 0) order by position)
       from (values ('masjid', 1), ('madrasah', 2), ('rajaban', 3)) as accounts(account, position)
       left join (
         select account, sum(income - expense) as amount
         from alfalah_cash.ledger group by account
       ) as balances using (account))
    end from alfalah_cash.settings where singleton;
$$;
revoke all on function public.alfalah_cash_balances() from public, anon, authenticated;
grant execute on function public.alfalah_cash_balances() to anon, authenticated;

create function public.alfalah_cash_admin_status()
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from auth.users
    where id = auth.uid() and raw_app_meta_data->>'alfalah_cash_admin' = 'true'
  ) then
    raise exception using errcode = '42501', message = 'cash_admin_required';
  end if;
  return (select reconciled_at is not null from alfalah_cash.settings where singleton);
end;
$$;
revoke all on function public.alfalah_cash_admin_status() from public, anon, authenticated;
grant execute on function public.alfalah_cash_admin_status() to authenticated;

create function public.alfalah_cash_record(
  entry_id uuid, cash_account text, cash_date date,
  cash_description text, cash_income bigint, cash_expense bigint
) returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.alfalah_cash_admin_status() then
    raise exception using errcode = '55000', message = 'cash_ledger_not_reconciled';
  end if;
  if cash_date > (now() at time zone 'Asia/Jakarta')::date then
    raise exception using errcode = '22023', message = 'cash_date_in_future';
  end if;
  insert into alfalah_cash.ledger (id, account, transaction_date, description, income, expense, created_by)
  values (entry_id, cash_account, cash_date, btrim(cash_description), cash_income, cash_expense, auth.uid())
  on conflict (id) do nothing;

  if not exists (
    select 1 from alfalah_cash.ledger where id = entry_id and created_by = auth.uid()
    and account = cash_account and transaction_date = cash_date and description = btrim(cash_description)
    and income = cash_income and expense = cash_expense
  ) then
    raise exception using errcode = '23505', message = 'cash_entry_conflict';
  end if;

  return entry_id;
end;
$$;
revoke all on function public.alfalah_cash_record(uuid, text, date, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.alfalah_cash_record(uuid, text, date, text, bigint, bigint) to authenticated;

commit;
