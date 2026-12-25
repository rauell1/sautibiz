-- The debt book: goods or money a customer has taken and not yet paid for.
create table customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index customers_name on customers (business_id, lower(name));
alter table customers enable row level security;

-- What a customer owes is always added up from these entries, so undoing one corrects the debt:
-- sales on credit and debts add to it, payments take away from it.
alter table transactions drop constraint transactions_kind_check;
alter table transactions add constraint transactions_kind_check
  check (kind in ('sale', 'expense', 'restock', 'adjustment', 'debt', 'payment'));
alter table transactions add column customer_id uuid references customers(id) on delete set null;
alter table transactions add column on_credit boolean not null default false;
create index transactions_by_customer on transactions (customer_id) where customer_id is not null;

-- Lets an owner who forgot the password back in. Scrambled like the password, and used once.
alter table businesses add column recovery_hash text;
