begin;

create or replace function public.alfalah_cash_details(cash_account text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with entries as (
    select id, transaction_date, created_at, description, category, income, expense
    from alfalah_cash.ledger where account = cash_account
  )
  select jsonb_build_object(
    'income', coalesce((select sum(income) from entries), 0),
    'expense', coalesce((select sum(expense) from entries), 0),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', transaction_date, 'description', description,
        'category', category, 'income', income, 'expense', expense
      ) order by transaction_date desc, created_at desc, id desc)
      from (select * from entries order by transaction_date desc, created_at desc, id desc limit 20) recent
    ), '[]'::jsonb)
  )
  from alfalah_cash.settings
  where singleton and reconciled_at is not null
    and cash_account in ('masjid', 'madrasah', 'rajaban');
$$;
revoke all on function public.alfalah_cash_details(text) from public, anon, authenticated;
grant execute on function public.alfalah_cash_details(text) to anon, authenticated;

commit;
