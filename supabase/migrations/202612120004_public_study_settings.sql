begin;
create or replace function public.alfalah_content_public()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'dkm', (select jsonb_agg(jsonb_build_object('role', value->>'role', 'name', value->>'name') order by position)
            from alfalah_content.documents, jsonb_array_elements(entries) with ordinality a(value, position)
            where section = 'dkm'),
    'study', coalesce((select jsonb_agg(jsonb_build_object(
        'title', value->>'title', 'speaker', value->>'speaker',
        'place', value->>'place', 'time', value->>'time') order by position)
      from alfalah_content.documents, jsonb_array_elements(entries) with ordinality a(value, position)
      where section = 'pengajian'), '[]'::jsonb),
    'notices', coalesce((select jsonb_agg(jsonb_build_object('date', value->>'date','title', value->>'title','body', value->>'body')
                       order by (value->>'date') desc, position desc)
      from alfalah_content.documents, jsonb_array_elements(entries) with ordinality a(value, position)
      where section = 'pengumuman'
        and (value->>'date')::timestamp <= now() at time zone 'Asia/Jakarta'
        and ((value->>'hours')::integer = 0 or (value->>'date')::timestamp + (value->>'hours')::integer * interval '1 hour'
             > now() at time zone 'Asia/Jakarta')), '[]'::jsonb)
  );
$$;
commit;
