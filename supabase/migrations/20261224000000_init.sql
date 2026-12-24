-- SautiBiz schema. Runs unchanged on Supabase, plain PostgreSQL and PGlite.
-- Money is stored in cents. Quantities allow three decimals (half a litre, 250 g).

create table businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  owner_name text not null check (length(owner_name) between 1 and 80),
  login text not null unique,
  password_hash text not null,
  is_demo boolean not null default false,
  currency text not null default 'KES',
  timezone text not null default 'Africa/Nairobi',
  settings jsonb not null default '{}'::jsonb,
  failed_logins integer not null default 0,
  locked_until timestamptz,
  ai_calls integer not null default 0,
  ai_calls_day date,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  business_id uuid not null references businesses(id) on delete cascade,
  expires_at timestamptz not null
);
create index sessions_business on sessions (business_id);

create table products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  aliases text[] not null default '{}',
  unit text not null default 'piece',
  price_cents bigint not null check (price_cents >= 0),
  cost_cents bigint check (cost_cents >= 0),
  stock numeric(12,3) not null default 0 check (stock >= 0),
  low_stock_at numeric(12,3) not null default 5 check (low_stock_at >= 0),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index products_name on products (business_id, lower(name)) where archived_at is null;

-- One row per change the owner asked for. It holds the exact command that was
-- read back, and it can move out of 'pending' only once, so a repeated "yes"
-- or a retried request cannot record the same sale twice.
create table actions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  request_id uuid,
  command jsonb not null,
  question jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (business_id, request_id)
);
create index actions_open on actions (business_id, created_at desc);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  action_id uuid unique references actions(id) on delete set null,
  kind text not null check (kind in ('sale', 'expense', 'restock', 'adjustment')),
  note text not null default '',
  total_cents bigint not null default 0 check (total_cents >= 0),
  created_at timestamptz not null default clock_timestamp(),
  voided_at timestamptz
);
create index transactions_by_day on transactions (business_id, created_at desc);

create table transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references transactions(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  product_name text not null,
  unit text not null,
  stock_delta numeric(12,3) not null,
  line_total_cents bigint not null default 0,
  line_cost_cents bigint
);
create index transaction_items_transaction on transaction_items (transaction_id);
create index transaction_items_product on transaction_items (product_id);

create table messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  channel text not null check (channel in ('whatsapp', 'practice')),
  external_id text unique,
  customer_name text not null,
  customer_phone text not null default '',
  body text not null,
  draft text not null,
  reply text,
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'dismissed')),
  sent_automatically boolean not null default false,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);
create index messages_by_status on messages (business_id, status, created_at desc);

-- The app talks to the database from the server only. Turning on row level
-- security without any policy closes Supabase's public REST API to these tables.
alter table businesses enable row level security;
alter table sessions enable row level security;
alter table products enable row level security;
alter table actions enable row level security;
alter table transactions enable row level security;
alter table transaction_items enable row level security;
alter table messages enable row level security;
