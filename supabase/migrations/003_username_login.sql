begin;

create table public.app_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9_]{3,32}$'),
  password_hash text not null check (password_hash ~ '^[a-f0-9]{32}:[a-f0-9]{128}$'),
  created_at timestamptz not null default now()
);

create table public.app_sessions (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid not null references public.app_users(id) on delete cascade,
  expires_at timestamptz not null
);

create index app_sessions_expiry_idx on public.app_sessions (expires_at);
create index app_sessions_user_idx on public.app_sessions (user_id);

create table public.app_auth_attempts (
  scope text primary key,
  attempts integer not null,
  window_started timestamptz not null
);

alter table public.app_users enable row level security;
alter table public.app_sessions enable row level security;
alter table public.app_auth_attempts enable row level security;
revoke all on public.app_users, public.app_sessions, public.app_auth_attempts from public, anon, authenticated;
grant select, insert on public.app_users to service_role;
grant select, insert, delete on public.app_sessions to service_role;
grant select, insert, update, delete on public.app_auth_attempts to service_role;

alter table public.prize_bonds add column app_created_by uuid references public.app_users(id) on delete set null;
alter table public.import_history add column app_created_by uuid references public.app_users(id) on delete set null;

create or replace function public.consume_app_auth_attempt(p_key text)
returns boolean
language sql
set search_path = ''
as $$
  insert into public.app_auth_attempts as current_attempts (scope, attempts, window_started)
  values (p_key, 1, statement_timestamp())
  on conflict (scope) do update set
    attempts = case when current_attempts.window_started <= statement_timestamp() - interval '15 minutes'
      then 1 else current_attempts.attempts + 1 end,
    window_started = case when current_attempts.window_started <= statement_timestamp() - interval '15 minutes'
      then statement_timestamp() else current_attempts.window_started end
  where current_attempts.attempts < 8
     or current_attempts.window_started <= statement_timestamp() - interval '15 minutes'
  returning true
$$;

revoke execute on function public.consume_app_auth_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_app_auth_attempt(text) to service_role;

create or replace function public.confirm_prize_bond_import(
  p_id uuid, p_user uuid, p_file text, p_total integer, p_invalid integer, p_rows jsonb
) returns jsonb language plpgsql set search_path = '' as $$
declare
  history public.import_history%rowtype;
  inserted integer;
begin
  -- A retry with the same ID returns the original summary, including after a lost response.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into history from public.import_history where id = p_id and app_created_by = p_user;
  if not found then
    insert into public.prize_bonds (alphabet, number, app_created_by)
    select distinct r.alphabet, r.number, p_user
    from jsonb_to_recordset(p_rows) as r(alphabet text, number text)
    order by r.number, r.alphabet
    on conflict do nothing;
    get diagnostics inserted = row_count;

    insert into public.import_history (id, app_created_by, file_name, total_rows, successful_rows, duplicate_rows, invalid_rows)
      values (p_id, p_user, p_file, p_total, inserted, p_total - p_invalid - inserted, p_invalid)
      returning * into history;
  end if;
  return jsonb_build_object('inserted', history.successful_rows, 'duplicates', history.duplicate_rows,
    'invalid', history.invalid_rows, 'total', history.total_rows);
end;
$$;

notify pgrst, 'reload schema';
commit;
