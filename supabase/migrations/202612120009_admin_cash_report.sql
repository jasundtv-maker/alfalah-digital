begin;

create function public.alfalah_cash_admin_report(
  cash_account text, start_date date, end_date date,
  search_text text default '', page_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare report jsonb;
begin
  if not public.alfalah_cash_admin_status() then
    raise exception using errcode = '55000', message = 'cash_ledger_not_reconciled';
  end if;
  if cash_account is null or cash_account not in ('all','masjid','madrasah','rajaban')
     or (start_date is not null and end_date is not null and start_date > end_date)
     or char_length(coalesce(search_text,'')) > 100
     or page_offset is null or page_offset < 0 then
    raise exception using errcode = '22023', message = 'invalid_report_filter';
  end if;
  with entries as (
    select id, account, transaction_date, description, category, legacy_operator, income, expense
    from alfalah_cash.ledger l
    where (cash_account = 'all' or l.account = cash_account)
      and (start_date is null or l.transaction_date >= start_date)
      and (end_date is null or l.transaction_date <= end_date)
      and (coalesce(btrim(search_text),'') = ''
        or strpos(lower(concat_ws(' ', l.description, l.category, l.legacy_operator, l.transaction_date::text)), lower(btrim(search_text))) > 0)
  ), paged as (
    select * from entries order by transaction_date desc, id desc limit 50 offset page_offset
  )
  select jsonb_build_object(
    'count', (select count(*) from entries),
    'income', coalesce((select sum(income) from entries), 0),
    'expense', coalesce((select sum(expense) from entries), 0),
    'rows', coalesce((select jsonb_agg(to_jsonb(paged) order by transaction_date desc, id desc) from paged), '[]'::jsonb)
  ) into report;
  return report;
end;
$$;

revoke all on function public.alfalah_cash_admin_report(text,date,date,text,integer) from public, anon, authenticated;
grant execute on function public.alfalah_cash_admin_report(text,date,date,text,integer) to authenticated;

commit;
