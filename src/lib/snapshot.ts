import type { Database, Queryable, Row } from "./db";
import type { Business } from "./types";

/** Long enough for this month's report on the last day of a month, and for the week before it. */
const DAYS = 35;
const TABLES = ["products", "customers", "transactions", "transaction_items"] as const;

/** What a phone needs to keep the shop open without internet. */
export interface Snapshot { business: Business; rows: Record<(typeof TABLES)[number], Row[]> }

/** Old entries are left out, except in the debt book, where every one counts towards what is owed. */
const RECENT = `t.business_id = $1 and (t.created_at > now() - interval '${DAYS} days' or t.customer_id is not null)`;

export async function takeSnapshot(db: Database, business: Business): Promise<Snapshot> {
  // One transaction, so a sale cannot fall between the stock and the history.
  return db.transaction(async (tx) => {
    await tx.query("set transaction isolation level repeatable read, read only");
    const rows = async (sql: string) => (await tx.query<{ row: Row }>(sql, [business.id])).map((r) => r.row);
    return {
      business,
      rows: {
        products: await rows("select to_jsonb(p) as row from products p where p.business_id = $1"),
        customers: await rows("select to_jsonb(c) as row from customers c where c.business_id = $1"),
        // The questions that led to an entry stay on the server.
        transactions: await rows(`select to_jsonb(t) - 'action_id' as row from transactions t where ${RECENT}`),
        transaction_items: await rows(
          `select to_jsonb(i) as row from transaction_items i join transactions t on t.id = i.transaction_id where ${RECENT}`,
        ),
      },
    };
  });
}

/** Fills an empty database. Columns that only one side knows are skipped, because the two can be a release apart. */
export async function loadSnapshot(db: Queryable, { business, rows }: Snapshot): Promise<void> {
  await db.query(
    `insert into businesses (id, name, owner_name, login, password_hash, is_demo, currency, timezone, settings)
     values ($1, $2, $3, 'offline', '', $4, $5, $6, $7::jsonb)`,
    [business.id, business.name, business.ownerName, business.isDemo, business.currency, business.timezone, JSON.stringify(business.settings)],
  );
  for (const table of TABLES) {
    const first = rows[table][0];
    if (!first) continue;
    const known = await db.query<{ name: string }>("select column_name as name from information_schema.columns where table_name = $1", [table]);
    const columns = known.map((c) => c.name).filter((name) => name in first).join(", ");
    await db.query(`insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::jsonb)`, [JSON.stringify(rows[table])]);
  }
}
