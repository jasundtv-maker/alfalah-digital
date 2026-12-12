begin;
create table alfalah_content.calendar (
  singleton boolean primary key default true check (singleton),
  version integer not null default 0,
  data jsonb not null default '{"corrections":{},"exceptions":[]}'
);
insert into alfalah_content.calendar default values;
alter table alfalah_content.calendar enable row level security;
revoke all on alfalah_content.calendar from public, anon, authenticated;

create function public.alfalah_calendar()
returns jsonb language sql stable security definer set search_path='' as $$
  select data || jsonb_build_object('version',version) from alfalah_content.calendar where singleton
$$;

create function public.alfalah_calendar_save(expected_version integer, settings jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare item jsonb; next_version integer;
begin
  perform public.alfalah_cash_admin_status();
  if octet_length(settings::text)>65536 or jsonb_typeof(settings->'corrections') is distinct from 'object'
    or jsonb_typeof(settings->'exceptions') is distinct from 'array' then
    raise exception using errcode='22023', message='invalid_calendar';
  end if;
  if jsonb_array_length(settings->'exceptions')>100 or exists (
    select 1 from jsonb_each_text(settings->'corrections') c
    where c.key not in ('Imsak','Subuh','Terbit','Dhuha','Dzuhur','Ashar','Maghrib','Isya')
       or c.value is null or c.value !~ '^-?([0-9]|1[0-5])$'
  ) then raise exception using errcode='22023', message='invalid_calendar'; end if;
  for item in select value from jsonb_array_elements(settings->'exceptions') loop
    if jsonb_typeof(item) is distinct from 'object'
      or (select count(*) from jsonb_each(item)) <> 8
      or not (item ?& array['date','title','mode','start','end','speaker','place','notes'])
      or exists (select 1 from jsonb_each(item) f where jsonb_typeof(f.value) <> 'string')
      or item->>'date' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
      or item->>'mode' not in ('cancel','change','special')
      or char_length(btrim(item->>'title')) not between 1 and 120
      or (item->>'mode' in ('cancel','change') and item->>'title' not in
           ('Pengajian Salasaan','Pengajian Malam Rebo','Pengajian Senenan Ibu-Ibu'))
      or char_length(item->>'speaker')>120 or char_length(item->>'place')>120 or char_length(item->>'notes')>250
      or (item->>'mode'='special' and coalesce(item->>'start','')='')
      or ((item->>'start' <> '' or item->>'end' <> '') and
          (item->>'start' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
          or item->>'end' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
          or item->>'end' <= item->>'start')) then
      raise exception using errcode='22023', message='invalid_agenda';
    end if;
    perform (item->>'date')::date;
  end loop;
  if exists (select 1 from jsonb_array_elements(settings->'exceptions') row
    group by row->>'date', row->>'title' having count(*)>1) then
    raise exception using errcode='22023', message='duplicate_agenda';
  end if;
  update alfalah_content.calendar set data=jsonb_build_object('corrections',settings->'corrections','exceptions',settings->'exceptions'),version=version+1
    where singleton and version=expected_version returning version into next_version;
  if next_version is null then raise exception using errcode='40001',message='calendar_changed'; end if;
  return next_version;
end;
$$;
revoke all on function public.alfalah_calendar(), public.alfalah_calendar_save(integer,jsonb) from public, anon, authenticated;
grant execute on function public.alfalah_calendar() to anon, authenticated;
grant execute on function public.alfalah_calendar_save(integer,jsonb) to authenticated;
commit;
