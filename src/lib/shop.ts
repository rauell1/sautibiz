import type { Database, Queryable, Row } from "./db";
import { lockOwed } from "./debts";
import type { Period, Product } from "./types";

/** Every query here takes the business id, so one shop can never reach another shop's records. */

export class ShopError extends Error {
  constructor(
    public code: "not_enough_stock" | "name_taken" | "not_found" | "already_settled" | "paid_too_much" | "already_paid",
    public product?: Product,
  ) {
    super(code);
  }
}

const toProduct = (r: Row): Product => ({
  id: r.id as string,
  name: r.name as string,
  aliases: r.aliases as string[],
  unit: r.unit as string,
  priceCents: Number(r.price_cents),
  costCents: r.cost_cents === null ? null : Number(r.cost_cents),
  stock: Number(r.stock),
  lowStockAt: Number(r.low_stock_at),
});

export async function listProducts(db: Queryable, businessId: string): Promise<Product[]> {
  const rows = await db.query(
    "select * from products where business_id = $1 and archived_at is null order by lower(name)",
    [businessId],
  );
  return rows.map(toProduct);
}

export type ProductInput = Omit<Product, "id">;

const isDuplicate = (error: unknown) => (error as { code?: string })?.code === "23505";

export async function createProduct(db: Queryable, businessId: string, p: ProductInput): Promise<Product> {
  try {
    const rows = await db.query(
      `insert into products (business_id, name, aliases, unit, price_cents, cost_cents, stock, low_stock_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning *`,
      [businessId, p.name, p.aliases, p.unit, p.priceCents, p.costCents, p.stock, p.lowStockAt],
    );
    return toProduct(rows[0]!);
  } catch (error) {
    if (isDuplicate(error)) throw new ShopError("name_taken");
    throw error;
  }
}

/** Changes a product's details. A stock change is also written to the history as a correction. */
export async function updateProduct(db: Database, businessId: string, id: string, p: ProductInput): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const product = await lockProduct(tx, businessId, id);
      await tx.query(
        `update products set name = $3, aliases = $4, unit = $5, price_cents = $6, cost_cents = $7, low_stock_at = $8
         where business_id = $1 and id = $2`,
        [businessId, id, p.name, p.aliases, p.unit, p.priceCents, p.costCents, p.lowStockAt],
      );
      if (p.stock !== product.stock) {
        await setStock(tx, businessId, { ...product, name: p.name, unit: p.unit }, p.stock);
      }
    });
  } catch (error) {
    if (isDuplicate(error)) throw new ShopError("name_taken");
    throw error;
  }
}

export async function archiveProduct(db: Queryable, businessId: string, id: string): Promise<void> {
  await db.query("update products set archived_at = now() where business_id = $1 and id = $2", [businessId, id]);
}

export async function setPrice(db: Queryable, businessId: string, id: string, priceCents: number): Promise<void> {
  const rows = await db.query(
    "update products set price_cents = $3 where business_id = $1 and id = $2 and archived_at is null returning id",
    [businessId, id, priceCents],
  );
  if (!rows.length) throw new ShopError("not_found");
}

async function lockProduct(tx: Queryable, businessId: string, id: string): Promise<Product> {
  const rows = await tx.query(
    "select * from products where business_id = $1 and id = $2 and archived_at is null for update",
    [businessId, id],
  );
  if (!rows[0]) throw new ShopError("not_found");
  return toProduct(rows[0]);
}

async function addTransaction(
  tx: Queryable,
  businessId: string,
  t: { kind: "sale" | "expense" | "restock" | "adjustment"; totalCents?: number; note?: string; actionId?: string; customerId?: string },
): Promise<string> {
  const rows = await tx.query<{ id: string }>(
    "insert into transactions (business_id, action_id, kind, note, total_cents, customer_id, on_credit) values ($1, $2, $3, $4, $5, $6, $6::uuid is not null) returning id",
    [businessId, t.actionId ?? null, t.kind, t.note ?? "", t.totalCents ?? 0, t.customerId ?? null],
  );
  return rows[0]!.id;
}

async function addItem(
  tx: Queryable,
  transactionId: string,
  product: Product,
  delta: number,
  totalCents = 0,
  costCents: number | null = null,
): Promise<void> {
  await tx.query(
    `insert into transaction_items (transaction_id, product_id, product_name, unit, stock_delta, line_total_cents, line_cost_cents)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [transactionId, product.id, product.name, product.unit, delta, totalCents, costCents],
  );
  await tx.query("update products set stock = stock + $2 where id = $1", [product.id, delta]);
}

export interface Line {
  productId: string;
  quantity: number;
  totalCents: number;
}

/** Records a sale and takes the goods out of stock. With a customer, it is on credit. Must run inside a transaction. */
export async function recordSale(tx: Queryable, businessId: string, lines: Line[], actionId?: string, customerId?: string): Promise<void> {
  const totalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
  const id = await addTransaction(tx, businessId, { kind: "sale", totalCents, actionId, customerId });
  // Locking in a fixed order stops two sales of the same goods from blocking each other for good.
  for (const line of [...lines].sort((a, b) => a.productId.localeCompare(b.productId))) {
    const product = await lockProduct(tx, businessId, line.productId);
    if (product.stock < line.quantity) throw new ShopError("not_enough_stock", product);
    const cost = product.costCents === null ? null : Math.round(product.costCents * line.quantity);
    await addItem(tx, id, product, -line.quantity, line.totalCents, cost);
  }
}

export async function recordRestock(
  tx: Queryable,
  businessId: string,
  lines: { productId: string; quantity: number }[],
  actionId?: string,
): Promise<void> {
  const id = await addTransaction(tx, businessId, { kind: "restock", actionId });
  for (const line of [...lines].sort((a, b) => a.productId.localeCompare(b.productId))) {
    await addItem(tx, id, await lockProduct(tx, businessId, line.productId), line.quantity);
  }
}

export async function setStock(tx: Queryable, businessId: string, product: Product, stock: number, actionId?: string) {
  const current = await lockProduct(tx, businessId, product.id);
  const id = await addTransaction(tx, businessId, { kind: "adjustment", actionId });
  await addItem(tx, id, { ...current, name: product.name, unit: product.unit }, stock - current.stock);
}

export async function recordExpense(tx: Queryable, businessId: string, amountCents: number, note: string, actionId?: string) {
  await addTransaction(tx, businessId, { kind: "expense", totalCents: amountCents, note, actionId });
}

export interface HistoryEntry {
  id: string;
  kind: "sale" | "expense" | "restock" | "adjustment" | "debt" | "payment";
  note: string;
  /** Whose debt it changed. */
  customer: string | null;
  onCredit: boolean;
  totalCents: number;
  createdAt: string;
  voided: boolean;
  items: { name: string; unit: string; delta: number }[];
}

export async function listHistory(
  db: Queryable,
  businessId: string,
  { limit = 50, onlyActive = false, id = null as string | null } = {},
): Promise<HistoryEntry[]> {
  const rows = await db.query(
    `select t.*, c.name as customer, coalesce((
       select json_agg(json_build_object('name', i.product_name, 'unit', i.unit, 'delta', i.stock_delta) order by i.product_name)
       from transaction_items i where i.transaction_id = t.id), '[]'::json) as items
     from transactions t left join customers c on c.id = t.customer_id
     where t.business_id = $1 and ($3::uuid is null or t.id = $3::uuid) and (not $4::boolean or t.voided_at is null)
     order by t.created_at desc limit $2`,
    [businessId, limit, id, onlyActive],
  );
  return rows.map((r) => ({
    id: r.id as string,
    kind: r.kind as HistoryEntry["kind"],
    note: r.note as string,
    customer: r.customer as string | null,
    onCredit: r.on_credit as boolean,
    totalCents: Number(r.total_cents),
    createdAt: new Date(r.created_at as string).toISOString(),
    voided: r.voided_at !== null,
    items: (r.items as HistoryEntry["items"]).map((i) => ({ ...i, delta: Number(i.delta) })),
  }));
}

/** Reverses an entry and puts the stock back. The entry stays in the history, marked as undone. */
export async function voidTransaction(tx: Queryable, businessId: string, id: string): Promise<void> {
  const rows = await tx.query(
    "update transactions set voided_at = now() where business_id = $1 and id = $2 and voided_at is null returning id, customer_id",
    [businessId, id],
  );
  if (!rows.length) throw new ShopError("already_settled");
  const customerId = rows[0]!.customer_id as string | null;
  // Without this, undoing goods that are already paid for would leave a debt below zero.
  if (customerId && (await lockOwed(tx, businessId, customerId)) < 0) throw new ShopError("already_paid");
  const items = await tx.query("select * from transaction_items where transaction_id = $1 order by product_id", [id]);
  for (const item of items) {
    const delta = Number(item.stock_delta);
    const stock = await tx.query("select * from products where id = $1 for update", [item.product_id]);
    const product = toProduct(stock[0]!);
    if (product.stock - delta < 0) throw new ShopError("not_enough_stock", product);
    await tx.query("update products set stock = stock - $2 where id = $1", [product.id, delta]);
  }
}

export interface Report {
  period: Period;
  salesCents: number;
  saleCount: number;
  expensesCents: number;
  /** Sales, less the buying cost of goods sold, less expenses. */
  profitCents: number;
  /** Products sold with no buying cost recorded, so the profit is too high. */
  missingCost: string[];
  best: { name: string; unit: string; quantity: number; totalCents: number }[];
  low: Product[];
  stock: Product[];
}

/** Limits t.created_at to the period, in the shop's own time zone. $2 is the period, $3 the zone. */
const IN_PERIOD = `
  (t.created_at at time zone $3)::date between
    case $2 when 'today' then (now() at time zone $3)::date
            when 'yesterday' then (now() at time zone $3)::date - 1
            when 'week' then date_trunc('week', now() at time zone $3)::date
            else date_trunc('month', now() at time zone $3)::date end
    and case $2 when 'yesterday' then (now() at time zone $3)::date - 1 else (now() at time zone $3)::date end`;

export async function getReport(
  db: Queryable,
  business: { id: string; timezone: string },
  period: Period,
): Promise<Report> {
  const params = [business.id, period, business.timezone];
  const [totals] = await db.query(
    `select coalesce(sum(total_cents) filter (where kind = 'sale'), 0) as sales,
            count(*) filter (where kind = 'sale') as sale_count,
            coalesce(sum(total_cents) filter (where kind = 'expense'), 0) as expenses
     from transactions t where t.business_id = $1 and t.voided_at is null and ${IN_PERIOD}`,
    params,
  );
  const sold = await db.query(
    `select max(i.product_name) as name, max(i.unit) as unit, -sum(i.stock_delta) as quantity,
            sum(i.line_total_cents) as total, coalesce(sum(i.line_cost_cents), 0) as cost,
            bool_or(i.line_cost_cents is null) as missing
     from transaction_items i join transactions t on t.id = i.transaction_id
     where t.business_id = $1 and t.kind = 'sale' and t.voided_at is null and ${IN_PERIOD}
     group by i.product_id order by total desc, name`,
    params,
  );
  const stock = await listProducts(db, business.id);
  const salesCents = Number(totals!.sales);
  const expensesCents = Number(totals!.expenses);
  const costCents = sold.reduce((sum, r) => sum + Number(r.cost), 0);
  return {
    period,
    salesCents,
    saleCount: Number(totals!.sale_count),
    expensesCents,
    profitCents: salesCents - costCents - expensesCents,
    missingCost: sold.filter((r) => r.missing).map((r) => r.name as string),
    best: sold.slice(0, 5).map((r) => ({
      name: r.name as string,
      unit: r.unit as string,
      quantity: Number(r.quantity),
      totalCents: Number(r.total),
    })),
    low: stock.filter((p) => p.stock <= p.lowStockAt),
    stock,
  };
}

export interface DaySales { /** Midday on that date, in UTC, so its name is the same in every time zone. */ date: string; salesCents: number }

/** Sales for each of the last seven days, oldest first, in the shop's own time zone. */
export async function getWeekSales(db: Queryable, business: { id: string; timezone: string }): Promise<DaySales[]> {
  const rows = await db.query(
    `select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(sum(t.total_cents), 0) as sales
     from generate_series((now() at time zone $2)::date - 6, (now() at time zone $2)::date, interval '1 day') as d(day)
     left join transactions t on t.business_id = $1 and t.kind = 'sale' and t.voided_at is null
       and (t.created_at at time zone $2)::date = d.day::date
     group by d.day order by d.day`,
    [business.id, business.timezone],
  );
  return rows.map((r) => ({ date: `${r.day}T12:00:00Z`, salesCents: Number(r.sales) }));
}
