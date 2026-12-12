-- Use existing Supabase Cron, pg_net and Vault. Secrets must already exist.
-- Keeps the WhatsApp switch and the owner approval gate untouched.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name='alfalah_wa_scheduler_key')
     or not exists (select 1 from vault.decrypted_secrets where name='alfalah_wa_gateway_jwt') then
    raise exception 'WhatsApp scheduler credentials are missing from Vault';
  end if;
  perform cron.schedule('alfalah-wa-broadcast','*/5 * * * *',$job$
    select net.http_post(
      url := 'https://zjgcsvqcyaucyyjcbzvd.supabase.co/functions/v1/wa-broadcast',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='alfalah_wa_gateway_jwt'),
        'X-Alfalah-Scheduler',(select decrypted_secret from vault.decrypted_secrets where name='alfalah_wa_scheduler_key')
      ),
      body := '{}'::jsonb, timeout_milliseconds := 35000
    )
    where exists (select 1 from alfalah_whatsapp.settings where singleton and enabled and owner_approved)
      and exists (select 1 from alfalah_whatsapp.queue where state='pending');
  $job$);
end;
$$;
