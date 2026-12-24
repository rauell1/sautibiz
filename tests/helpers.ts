import { randomUUID } from "node:crypto";
import { signUp } from "@/lib/accounts";
import { migrate, openEmbedded, openPostgres, type Database } from "@/lib/db";
import { createProduct } from "@/lib/shop";
import type { Business, Settings } from "@/lib/types";

/** Uses the embedded database, or a real PostgreSQL server when TEST_DATABASE_URL is set. */
export async function testDb(): Promise<Database> {
  const url = process.env.TEST_DATABASE_URL;
  const db = url ? await openPostgres(url) : await openEmbedded();
  await migrate(db);
  return db;
}

export async function testShop(db: Database, settings: Partial<Settings> = {}): Promise<Business> {
  const business = await signUp(db, {
    shop: "Test shop", owner: "Tester", login: `${randomUUID()}@example.com`, password: "a long password", settings,
  });
  if (business === "taken") throw new Error("login taken");
  const add = (name: string, aliases: string[], unit: string, price: number, cost: number | null, stock: number) =>
    createProduct(db, business.id, { name, aliases, unit, priceCents: price * 100, costCents: cost === null ? null : cost * 100, stock, lowStockAt: 5 });
  await add("Sugar", ["sukari"], "packet", 160, 135, 20);
  await add("Cooking oil", ["mafuta"], "litre", 320, 270, 10);
  await add("White bread", ["mkate"], "loaf", 70, null, 6);
  await add("Brown bread", [], "loaf", 80, 60, 6);
  return business;
}
