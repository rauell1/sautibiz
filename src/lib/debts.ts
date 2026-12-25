import type { Queryable } from "./db";
import { ShopError, type Mark } from "./shop";

/** The debt book. As in shop.ts, every query takes the business id. */

export interface Customer {
  id: string;
  name: string;
  owedCents: number;
  /** When this customer last took something or paid. */
  lastAt: string | null;
}

const OWED = `coalesce(sum(case when t.kind = 'payment' then -t.total_cents
  when t.kind = 'debt' or t.on_credit then t.total_cents else 0 end) filter (where t.voided_at is null), 0)`;

/** Everyone in the debt book, the largest debt first. */
export async function listCustomers(db: Queryable, businessId: string): Promise<Customer[]> {
  const rows = await db.query(
    `select c.id, c.name, ${OWED} as owed, max(t.created_at) filter (where t.voided_at is null) as last_at
     from customers c left join transactions t on t.customer_id = c.id
     where c.business_id = $1 group by c.id order by owed desc, lower(c.name)`,
    [businessId],
  );
  return rows.map((r) => ({
    id: r.id as string,
    name: r.name as string,
    owedCents: Number(r.owed),
    lastAt: r.last_at ? new Date(r.last_at as string).toISOString() : null,
  }));
}

export const totalOwed = (customers: Customer[]) => customers.reduce((sum, c) => sum + c.owedCents, 0);

/** Finds a customer by name, or writes a new one in the book. */
export async function customerNamed(tx: Queryable, businessId: string, name: string): Promise<string> {
  await tx.query(
    "insert into customers (business_id, name) values ($1, $2) on conflict (business_id, lower(name)) do nothing",
    [businessId, name],
  );
  const [row] = await tx.query("select id from customers where business_id = $1 and lower(name) = lower($2)", [businessId, name]);
  return row!.id as string;
}

/** Locks the customer first, so that two changes to one debt cannot both count on the same balance. */
export async function lockOwed(tx: Queryable, businessId: string, customerId: string): Promise<number> {
  const locked = await tx.query("select id from customers where business_id = $1 and id = $2 for update", [businessId, customerId]);
  if (!locked.length) throw new ShopError("not_found");
  const [row] = await tx.query(`select ${OWED} as owed from transactions t where t.customer_id = $1`, [customerId]);
  return Number(row!.owed);
}

/** Writes down money a customer owes. Must run inside a transaction. */
export async function recordDebt(tx: Queryable, businessId: string, customerId: string, amountCents: number, note: string, mark: Mark = {}) {
  await tx.query(
    "insert into transactions (id, business_id, action_id, kind, note, total_cents, customer_id, created_at) values (coalesce($2::uuid, gen_random_uuid()), $1, $2, 'debt', $3, $4, $5, coalesce($6::timestamptz, clock_timestamp()))",
    [businessId, mark.id ?? null, note, amountCents, customerId, mark.at ?? null],
  );
}

/** Takes a payment off a debt. A payment larger than the debt is refused. Must run inside a transaction. */
export async function recordPayment(tx: Queryable, businessId: string, customerId: string, amountCents: number, mark: Mark = {}) {
  if (amountCents > (await lockOwed(tx, businessId, customerId))) throw new ShopError("paid_too_much");
  await tx.query(
    "insert into transactions (id, business_id, action_id, kind, total_cents, customer_id, created_at) values (coalesce($2::uuid, gen_random_uuid()), $1, $2, 'payment', $3, $4, coalesce($5::timestamptz, clock_timestamp()))",
    [businessId, mark.id ?? null, amountCents, customerId, mark.at ?? null],
  );
}

/** Takes a name out of the book once nothing is owed. The entries stay in the history without the name. */
export async function forgetCustomer(tx: Queryable, businessId: string, customerId: string): Promise<void> {
  if ((await lockOwed(tx, businessId, customerId)) !== 0) throw new ShopError("already_settled");
  await tx.query("delete from customers where business_id = $1 and id = $2", [businessId, customerId]);
}
