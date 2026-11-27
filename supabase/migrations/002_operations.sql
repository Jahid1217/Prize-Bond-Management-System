begin;

-- The authenticated Next.js routes are the sole database entry point.
revoke all on public.prize_bonds, public.import_history from public, anon, authenticated;
grant select, insert on public.prize_bonds, public.import_history to service_role;

create index if not exists prize_bonds_recent_idx on public.prize_bonds (created_at desc, id desc);
create index if not exists import_history_recent_idx on public.import_history (created_at desc, id desc);

create or replace function public.stamp_prize_bond_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = statement_timestamp();
  return new;
end;
$$;

drop trigger if exists prize_bond_updated on public.prize_bonds;
create trigger prize_bond_updated before update on public.prize_bonds
for each row execute function public.stamp_prize_bond_update();

create or replace function public.search_prize_bonds(p_numbers text[])
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('number', number, 'alphabet', alphabet)
    order by number, alphabet nulls last), '[]'::jsonb)
  from public.prize_bonds
  where number = any(p_numbers)
$$;

create or replace function public.existing_prize_bond_rows(p_rows jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(r.row_number), '[]'::jsonb)
  from jsonb_to_recordset(p_rows) as r(row_number integer, alphabet text, number text)
  join public.prize_bonds b on b.number = r.number
    and coalesce(b.alphabet, '') = coalesce(r.alphabet, '')
$$;

create or replace function public.prize_bond_dashboard()
returns jsonb language sql stable set search_path = '' as $$
  with totals as (
    select count(*) as total, count(distinct number) as unique_numbers,
           count(alphabet) as with_alphabet, count(*) - count(alphabet) as without_alphabet
    from public.prize_bonds
  ), recent as (
    select id, file_name, total_rows, successful_rows, duplicate_rows, invalid_rows, created_at
    from public.import_history order by created_at desc, id desc limit 5
  )
  select to_jsonb(totals) || jsonb_build_object(
    'import_count', (select count(*) from public.import_history),
    'recent', (select coalesce(jsonb_agg(to_jsonb(recent) order by created_at desc, id desc), '[]'::jsonb) from recent)
  ) from totals
$$;

create or replace function public.confirm_prize_bond_import(
  p_id uuid, p_user uuid, p_file text, p_total integer, p_invalid integer, p_rows jsonb
) returns jsonb language plpgsql set search_path = '' as $$
declare
  history public.import_history%rowtype;
  inserted integer;
begin
  -- A retry with the same ID returns the original summary, including after a lost response.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into history from public.import_history where id = p_id and created_by = p_user;
  if not found then
    insert into public.prize_bonds (alphabet, number, created_by)
    select distinct r.alphabet, r.number, p_user
    from jsonb_to_recordset(p_rows) as r(alphabet text, number text)
    order by r.number, r.alphabet
    on conflict do nothing;
    get diagnostics inserted = row_count;

    insert into public.import_history (id, created_by, file_name, total_rows, successful_rows, duplicate_rows, invalid_rows)
      values (p_id, p_user, p_file, p_total, inserted, p_total - p_invalid - inserted, p_invalid)
      returning * into history;
  end if;
  return jsonb_build_object('inserted', history.successful_rows, 'duplicates', history.duplicate_rows,
    'invalid', history.invalid_rows, 'total', history.total_rows);
end;
$$;

revoke execute on function public.stamp_prize_bond_update(),
  public.search_prize_bonds(text[]), public.existing_prize_bond_rows(jsonb),
  public.prize_bond_dashboard(), public.confirm_prize_bond_import(uuid, uuid, text, integer, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.search_prize_bonds(text[]), public.existing_prize_bond_rows(jsonb),
  public.prize_bond_dashboard(), public.confirm_prize_bond_import(uuid, uuid, text, integer, integer, jsonb)
  to service_role;

notify pgrst, 'reload schema';

commit;
