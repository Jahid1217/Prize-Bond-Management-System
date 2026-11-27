create table if not exists public.prize_bonds (
  id uuid primary key default gen_random_uuid(),
  alphabet varchar(2),
  number varchar(7) not null check (number ~ '^[0-9]{7}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint prize_bonds_alphabet_format check (alphabet is null or alphabet ~ '^[A-Z]{2}$')
);

create unique index if not exists prize_bonds_alphabet_number_unique
  on public.prize_bonds (coalesce(alphabet, ''), number);
create index if not exists prize_bonds_number_idx on public.prize_bonds (number);

create table if not exists public.import_history (
  id uuid primary key default gen_random_uuid(),
  file_name text,
  total_rows integer not null default 0,
  successful_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  invalid_rows integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

alter table public.prize_bonds enable row level security;
alter table public.import_history enable row level security;

notify pgrst, 'reload schema';
