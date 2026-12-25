import { randomUUID } from "node:crypto";
import type { Queryable } from "./db";
import { draftReply } from "./messages";
import { GOODS } from "./samples";
import type { Business, Product } from "./types";

/**
 * Fills a practice shop: goods, a day of trading that adds up to KES 4,500, two debts and two customer messages.
 * Each table is written in one statement, because the database can be far from the server.
 */
export async function seedDemo(tx: Queryable, business: Business): Promise<void> {
  const sw = business.settings.language === "sw";
  const products: Record<string, Product> = {};
  for (const [en, swName, unit, price, cost, stock, lowStockAt, aliases] of GOODS) {
    const name = sw ? swName : en;
    products[en] = {
      id: randomUUID(),
      name,
      aliases: aliases.filter((a) => a !== name.toLowerCase()),
      unit,
      priceCents: price * 100,
      costCents: cost * 100,
      stock,
      lowStockAt,
    };
  }
  const sale = (sold: Record<string, number>, daysAgo: number) => {
    const id = randomUUID();
    const items = Object.entries(sold).map(([name, quantity]) => {
      const p = products[name]!;
      return {
        transaction_id: id, product_id: p.id, product_name: p.name, unit: p.unit, stock_delta: -quantity,
        line_total_cents: p.priceCents * quantity, line_cost_cents: p.costCents! * quantity,
      };
    });
    return { id, kind: "sale", note: "", total_cents: items.reduce((sum, i) => sum + i.line_total_cents, 0), days_ago: daysAgo, items };
  };
  const expense = (cents: number, note: string, daysAgo: number) => ({
    id: randomUUID(), kind: "expense", note, total_cents: cents, days_ago: daysAgo, items: [],
  });
  const trading = [
    ...EARLIER.map((sold, index) => sale(sold, EARLIER.length + 1 - index)),
    sale(YESTERDAY, 1),
    expense(45000, sw ? "umeme" : "electricity", 1),
    ...Object.entries(TODAY).map(([name, quantity]) => sale({ [name]: quantity }, 0)),
    expense(30000, sw ? "usafiri" : "transport", 0),
  ];

  await tx.query(
    `insert into products (id, business_id, name, aliases, unit, price_cents, cost_cents, stock, low_stock_at)
     select r.id, $1, r.name, r.aliases, r.unit, r."priceCents", r."costCents", r.stock, r."lowStockAt"
     from jsonb_to_recordset($2::jsonb) as r(id uuid, name text, aliases text[], unit text, "priceCents" bigint, "costCents" bigint, stock numeric, "lowStockAt" numeric)`,
    [business.id, JSON.stringify(Object.values(products))],
  );
  // One microsecond apart, so the history keeps this order.
  await tx.query(
    `insert into transactions (id, business_id, kind, note, total_cents, created_at)
     select r.id, $1, r.kind, r.note, r.total_cents, now() - make_interval(days => r.days_ago) + r.position * interval '1 microsecond'
     from jsonb_to_recordset($2::jsonb) as r(id uuid, kind text, note text, total_cents bigint, days_ago int, position int)`,
    [business.id, JSON.stringify(trading.map(({ items: _, ...t }, position) => ({ ...t, position })))],
  );
  await tx.query(
    `insert into transaction_items (transaction_id, product_id, product_name, unit, stock_delta, line_total_cents, line_cost_cents)
     select r.* from jsonb_to_recordset($1::jsonb) as r(transaction_id uuid, product_id uuid, product_name text, unit text, stock_delta numeric, line_total_cents bigint, line_cost_cents bigint)`,
    [JSON.stringify(trading.flatMap((t) => t.items))],
  );

  // Two customers who still have to pay.
  await tx.query(
    `with book as (
       insert into customers (business_id, name) values ($1, 'Mama Njeri'), ($1, 'Otieno') returning id, name
     )
     insert into transactions (business_id, kind, note, total_cents, customer_id, created_at)
     select $1, 'debt', $2, case name when 'Otieno' then 24000 else 65000 end, id,
       now() - make_interval(days => case name when 'Otieno' then 2 else 4 end) from book`,
    [business.id, sw ? "deni la awali" : "earlier debt"],
  );

  const samples: [string, string, Product[]][] = sw
    ? [
        ["Brian", "Habari, mna mafuta ya kupikia? Ni bei gani?", [products["Cooking oil"]!]],
        ["Wanjiku", "Mkate na maziwa ziko leo?", [products.Bread!, products.Milk!]],
      ]
    : [
        ["Brian", "Do you have cooking oil available, and how much is it?", [products["Cooking oil"]!]],
        ["Wanjiku", "Hi, is there bread and milk today?", [products.Bread!, products.Milk!]],
      ];
  const messages = samples.map(([customer, body, about], index) => ({
    customer, body, draft: draftReply(about, business.settings.language, business.currency), minutes: 30 - index * 10,
  }));
  await tx.query(
    `insert into messages (business_id, channel, customer_name, body, draft, created_at)
     select $1, 'practice', r.customer, r.body, r.draft, now() - make_interval(mins => r.minutes)
     from jsonb_to_recordset($2::jsonb) as r(customer text, body text, draft text, minutes int)`,
    [business.id, JSON.stringify(messages)],
  );
}

const TODAY: Record<string, number> = { Sugar: 5, "Cooking oil": 4, "Maize flour": 4, Bread: 5, Milk: 5, Rice: 5, Soap: 2 };
const YESTERDAY: Record<string, number> = { Sugar: 8, "Cooking oil": 3, Bread: 9, Eggs: 30, Soap: 4 };
/** Two to six days ago, oldest first, so the week in the reports has a shape. */
const EARLIER: Record<string, number>[] = [
  { Sugar: 4, Bread: 8, Milk: 10, "Cooking oil": 2 },
  { "Maize flour": 6, "Cooking oil": 4, Sugar: 5, Bread: 7 },
  { Bread: 6, Milk: 8, Soap: 5 },
  { Rice: 6, "Cooking oil": 5, Sugar: 6, Eggs: 30, Milk: 6 },
  { "Maize flour": 8, "Cooking oil": 5, Bread: 9, Rice: 4, Sugar: 5, Soap: 4 },
];
