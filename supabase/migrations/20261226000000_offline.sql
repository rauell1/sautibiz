-- Set when goods were sold offline that the records say were not there. Cleared when the owner counts them.
alter table products add column needs_count boolean not null default false;
