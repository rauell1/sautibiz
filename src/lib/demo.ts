import type { Queryable } from "./db";
import { draftReply } from "./messages";
import { createProduct, recordExpense, recordSale } from "./shop";
import type { Business, Product } from "./types";

type Sample = [en: string, sw: string, unit: string, price: number, cost: number, stock: number, low: number, aliases: string[]];

const GOODS: Sample[] = [
  ["Sugar", "Sukari", "packet", 160, 135, 20, 6, ["sukari", "sugar"]],
  ["Cooking oil", "Mafuta ya kupikia", "litre", 320, 270, 18, 5, ["mafuta", "oil", "cooking oil"]],
  ["Maize flour", "Unga wa mahindi", "packet", 190, 165, 14, 6, ["unga", "flour", "maize flour", "unga wa ugali"]],
  ["Bread", "Mkate", "loaf", 70, 58, 12, 5, ["mkate", "mikate", "bread"]],
  ["Milk", "Maziwa", "packet", 60, 50, 7, 8, ["maziwa", "milk"]],
  ["Eggs", "Mayai", "piece", 18, 13, 60, 30, ["mayai", "yai", "eggs"]],
  ["Rice", "Mchele", "kilogram", 180, 145, 25, 8, ["mchele", "rice"]],
  ["Soap", "Sabuni", "bar", 55, 40, 3, 5, ["sabuni", "soap"]],
];

/** Fills a practice shop: goods, a day of trading that adds up to KES 4,500, and two customer messages. */
export async function seedDemo(tx: Queryable, business: Business): Promise<void> {
  const sw = business.settings.language === "sw";
  const products: Record<string, Product> = {};
  for (const [en, swName, unit, price, cost, stock, low, aliases] of GOODS) {
    const name = sw ? swName : en;
    products[en] = await createProduct(tx, business.id, {
      name,
      aliases: aliases.filter((a) => a !== name.toLowerCase()),
      unit,
      priceCents: price * 100,
      costCents: cost * 100,
      stock: stock + (TODAY[en] ?? 0) + (YESTERDAY[en] ?? 0),
      lowStockAt: low,
    });
  }
  const line = (name: string, quantity: number) => ({
    productId: products[name]!.id,
    quantity,
    totalCents: products[name]!.priceCents * quantity,
  });
  const lines = (sold: Record<string, number>) => Object.entries(sold).map(([name, quantity]) => line(name, quantity));

  await recordSale(tx, business.id, lines(YESTERDAY));
  await recordExpense(tx, business.id, 45000, sw ? "umeme" : "electricity");
  await tx.query("update transactions set created_at = created_at - interval '1 day' where business_id = $1", [business.id]);
  for (const [name, quantity] of Object.entries(TODAY)) await recordSale(tx, business.id, [line(name, quantity)]);
  await recordExpense(tx, business.id, 30000, sw ? "usafiri" : "transport");

  const samples: [string, string, Product[]][] = sw
    ? [
        ["Brian", "Habari, mna mafuta ya kupikia? Ni bei gani?", [products["Cooking oil"]!]],
        ["Wanjiku", "Mkate na maziwa ziko leo?", [products.Bread!, products.Milk!]],
      ]
    : [
        ["Brian", "Do you have cooking oil available, and how much is it?", [products["Cooking oil"]!]],
        ["Wanjiku", "Hi, is there bread and milk today?", [products.Bread!, products.Milk!]],
      ];
  for (const [index, [customer, body, about]] of samples.entries()) {
    await tx.query(
      `insert into messages (business_id, channel, customer_name, body, draft, created_at)
       values ($1, 'practice', $2, $3, $4, now() - make_interval(mins => $5::int))`,
      [business.id, customer, body, draftReply(about, business.settings.language, business.currency), 30 - index * 10],
    );
  }
}

const TODAY: Record<string, number> = { Sugar: 5, "Cooking oil": 4, "Maize flour": 4, Bread: 5, Milk: 5, Rice: 5, Soap: 2 };
const YESTERDAY: Record<string, number> = { Sugar: 8, "Cooking oil": 3, Bread: 9, Eggs: 30, Soap: 4 };
