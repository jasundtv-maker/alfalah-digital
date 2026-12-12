begin;

create schema if not exists alfalah_migration;
revoke all on schema alfalah_migration from public, anon, authenticated;

create table if not exists alfalah_migration.workbook_snapshots (
  sha256 text primary key,
  captured_at timestamptz not null,
  workbook bytea not null,
  sheet_names text[] not null check (cardinality(sheet_names) > 0),
  constraint matching_checksum check (sha256 = encode(pg_catalog.sha256(workbook), 'hex'))
);

alter table alfalah_migration.workbook_snapshots enable row level security;
revoke all on table alfalah_migration.workbook_snapshots from public, anon, authenticated;

commit;
