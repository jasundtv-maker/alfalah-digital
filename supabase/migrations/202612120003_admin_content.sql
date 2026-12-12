begin;
create schema alfalah_content;
revoke all on schema alfalah_content from public, anon, authenticated;
create table alfalah_content.documents (
  section text primary key check (section in ('jamaah','dkm','pengumuman','pengajian')),
  version integer not null default 0,
  entries jsonb not null default '[]',
  updated_by uuid references auth.users(id) on delete set null
);
alter table alfalah_content.documents enable row level security;
revoke all on table alfalah_content.documents from public, anon, authenticated;
insert into alfalah_content.documents(section) values ('jamaah'),('dkm'),('pengumuman'),('pengajian');

create function public.alfalah_content_admin_read(section_name text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.alfalah_cash_admin_status();
  return (select jsonb_build_object('version', version, 'entries', entries)
          from alfalah_content.documents where section = section_name);
end;
$$;

create function public.alfalah_content_admin_save(section_name text, expected_version integer, new_entries jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  entry jsonb;
  fields text[];
  next_version integer;
begin
  perform public.alfalah_cash_admin_status();
  fields := case section_name
    when 'jamaah' then array['name','gender','phone','active','notes']
    when 'dkm' then array['level','role','name']
    when 'pengumuman' then array['date','title','body','hours']
    when 'pengajian' then array['title','speaker','place','time','notes']
  end;
  if fields is null or jsonb_typeof(new_entries) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'invalid_section';
  end if;
  if jsonb_array_length(new_entries) > 1000 or octet_length(new_entries::text) > 524288 then
    raise exception using errcode = '22023', message = 'too_much_data';
  end if;
  for entry in select value from jsonb_array_elements(new_entries) loop
    if jsonb_typeof(entry) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'invalid_entry';
    end if;
    if not (entry ?& fields) or exists (
      select 1 from jsonb_each(entry) f
      where not (f.key = any(fields)) or jsonb_typeof(f.value) <> 'string'
        or char_length(f.value #>> '{}') > case when f.key = 'body' then 5000 else 500 end
    ) then
      raise exception using errcode = '22023', message = 'invalid_fields';
    end if;
    if (case section_name
      when 'jamaah' then btrim(entry->>'name') = '' or entry->>'gender' not in ('L','P','')
        or entry->>'active' not in ('Ya','Tidak') or entry->>'phone' !~ '^[0-9]{0,16}$'
      when 'dkm' then btrim(entry->>'level') = '' or btrim(entry->>'role') = '' or btrim(entry->>'name') = ''
      when 'pengumuman' then btrim(entry->>'title') = '' or btrim(entry->>'body') = ''
        or entry->>'date' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'
        or entry->>'hours' !~ '^\d{1,5}$'
      when 'pengajian' then btrim(entry->>'title') = ''
      else true
    end) then
      raise exception using errcode = '22023', message = 'invalid_value';
    end if;
    if section_name = 'pengumuman' then
      perform (entry->>'date')::timestamp;
    end if;
  end loop;
  if section_name = 'jamaah' and exists (
    select 1 from jsonb_array_elements(new_entries) as item(value)
    where value->>'phone' <> ''
    group by value->>'phone' having count(*) > greatest(1, (
      select count(*) from alfalah_content.documents d, jsonb_array_elements(d.entries) old(value)
      where d.section = 'jamaah' and old.value->>'phone' = item.value->>'phone'
    ))
  ) then
    raise exception using errcode = '22023', message = 'duplicate_phone';
  end if;
  update alfalah_content.documents set entries = new_entries, version = version + 1, updated_by = auth.uid()
  where section = section_name and version = expected_version
  returning version into next_version;
  if next_version is null then
    raise exception using errcode = '40001', message = 'content_changed';
  end if;
  return next_version;
end;
$$;

create function public.alfalah_content_public()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'dkm', (select jsonb_agg(jsonb_build_object('role', value->>'role', 'name', value->>'name') order by position)
            from alfalah_content.documents, jsonb_array_elements(entries) with ordinality a(value, position)
            where section = 'dkm'),
    'notices', coalesce((select jsonb_agg(jsonb_build_object('date', value->>'date','title', value->>'title','body', value->>'body')
                       order by (value->>'date') desc, position desc)
      from alfalah_content.documents, jsonb_array_elements(entries) with ordinality a(value, position)
      where section = 'pengumuman'
        and (value->>'date')::timestamp <= now() at time zone 'Asia/Jakarta'
        and ((value->>'hours')::integer = 0 or (value->>'date')::timestamp + (value->>'hours')::integer * interval '1 hour'
             > now() at time zone 'Asia/Jakarta')), '[]'::jsonb)
  );
$$;
revoke all on function public.alfalah_content_admin_read(text) from public, anon, authenticated;
revoke all on function public.alfalah_content_admin_save(text,integer,jsonb) from public, anon, authenticated;
revoke all on function public.alfalah_content_public() from public, anon, authenticated;
grant execute on function public.alfalah_content_admin_read(text), public.alfalah_content_admin_save(text,integer,jsonb) to authenticated;
grant execute on function public.alfalah_content_public() to anon, authenticated;
commit;
