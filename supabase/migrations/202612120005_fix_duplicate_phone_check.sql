begin;
create or replace function public.alfalah_content_admin_save(section_name text, expected_version integer, new_entries jsonb)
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
    with incoming as (
      select value->>'phone' as phone, count(*) as uses
      from jsonb_array_elements(new_entries)
      where value->>'phone' <> ''
      group by value->>'phone'
    ), existing as (
      select value->>'phone' as phone, count(*) as uses
      from alfalah_content.documents d, jsonb_array_elements(d.entries)
      where d.section = 'jamaah'
      group by value->>'phone'
    )
    select 1 from incoming left join existing using (phone)
    where incoming.uses > greatest(1, coalesce(existing.uses, 0))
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

commit;
