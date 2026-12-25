import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { respond } from "@/lib/assistant";
import type { Database } from "@/lib/db";
import { listCustomers } from "@/lib/debts";
import { getReport, listHistory, listProducts } from "@/lib/shop";
import { syncChanges, type Change } from "@/lib/sync";
import type { Business } from "@/lib/types";
import { testDb, testShop } from "./helpers";

let db: Database;
let shop: Business;
beforeAll(async () => { db = await testDb(); });
afterAll(() => db.close());
beforeEach(async () => { shop = await testShop(db); });

const product = async (name: string, business = shop) => (await listProducts(db, business.id)).find((p) => p.name === name)!;
const change = (command: Change["command"], at = new Date(), more: Partial<Change> = {}): Change => ({ id: randomUUID(), at: at.toISOString(), command, ...more });
const send = (changes: Change[], sentAt = new Date(), business = shop) => syncChanges(db, business, { sentAt: sentAt.toISOString(), changes });
const say = (text: string, more = {}) => respond(db, shop, { text, ...more });
const sale = async (name: string, quantity: number, customer?: string) => {
  const p = await product(name);
  return { do: "sale" as const, lines: [{ productId: p.id, quantity, totalCents: p.priceCents * quantity }], ...(customer && { customer }) };
};
const HOUR = 3_600_000;

it("saves an offline sale once, however often it is sent", async () => {
  const sold = change(await sale("Sugar", 3));
  expect((await send([sold])).results).toEqual([{ id: sold.id, status: "saved" }]);
  expect((await send([sold])).results).toEqual([{ id: sold.id, status: "already" }]);
  expect((await product("Sugar")).stock).toBe(17);
  expect(await listHistory(db, shop.id)).toHaveLength(1);
});

it("saves it once when two copies arrive at the same time", async () => {
  const sold = change(await sale("Sugar", 3));
  const both = await Promise.all([send([sold]), send([sold])]);
  expect(both.map((r) => r.results[0]!.status).sort()).toEqual(["already", "saved"]);
  expect((await product("Sugar")).stock).toBe(17);
});

it("keeps the time it happened, so yesterday's sale is not counted today", async () => {
  await send([change(await sale("Sugar", 1), new Date(Date.now() - 24 * HOUR))]);
  expect((await getReport(db, shop, "today")).saleCount).toBe(0);
  expect((await getReport(db, shop, "yesterday")).saleCount).toBe(1);
});

it("corrects a wrong phone clock, and never dates an entry in the future", async () => {
  const wrong = Date.now() + 90 * 24 * HOUR;
  await send([change(await sale("Sugar", 1), new Date(wrong - 2 * HOUR))], new Date(wrong));
  const [entry] = await listHistory(db, shop.id);
  expect(Math.abs(Date.now() - 2 * HOUR - Date.parse(entry!.createdAt))).toBeLessThan(60_000);
  await send([change(await sale("Sugar", 1), new Date(Date.now() + 5 * HOUR))]);
  expect(Date.parse((await listHistory(db, shop.id))[0]!.createdAt)).toBeLessThanOrEqual(Date.now() + 1000);
});

it("saves a sale when stock ran short, sets the stock to zero and asks for a count", async () => {
  const sold = change(await sale("White bread", 8));
  const { results } = await send([sold]);
  expect(results[0]).toMatchObject({ status: "saved", notice: expect.stringContaining("White bread") });
  expect(await product("White bread")).toMatchObject({ stock: 0, needsCount: true });
  expect((await getReport(db, shop, "today")).salesCents).toBe(8 * 7000);
  // Asking again gives the same message, because the first reply may have been lost.
  expect((await send([sold])).results[0]!.notice).toBe(results[0]!.notice);

  // Undoing the sale brings back only what the records had plus the correction.
  await say("undo");
  await say("yes");
  expect((await product("White bread")).stock).toBe(8);

  await say("set white bread stock to 4");
  await say("yes");
  expect(await product("White bread")).toMatchObject({ stock: 4, needsCount: false });
});

it("undoes an entry that was made and undone offline", async () => {
  const sold = change(await sale("Sugar", 3));
  const undo = change({ do: "undo", transactionId: sold.id });
  expect((await send([sold, undo])).results.map((r) => r.status)).toEqual(["saved", "saved"]);
  expect((await product("Sugar")).stock).toBe(20);
  // Undone on another device as well: nothing more happens.
  expect((await send([change({ do: "undo", transactionId: sold.id })])).results[0]!.status).toBe("saved");
  expect((await product("Sugar")).stock).toBe(20);
});

it("sells a product that was added offline, and keeps both when the name was taken meanwhile", async () => {
  const id = randomUUID();
  const { results } = await send([
    change({ do: "product", id, name: "sugar", unit: "packet", priceCents: 15000, stock: 10 }),
    change({ do: "sale", lines: [{ productId: id, quantity: 4, totalCents: 60000 }] }),
  ]);
  expect(results.map((r) => r.status)).toEqual(["saved", "saved"]);
  expect(results[0]!.notice).toContain("sugar (2)");
  expect((await product("sugar (2)")).stock).toBe(6);
  expect((await product("Sugar")).stock).toBe(20);
});

it("applies later changes to a count that was made earlier", async () => {
  const counted = new Date(Date.now() - 2 * HOUR);
  await say("sold 3 sugar");
  await say("yes");
  await send([change({ do: "set_stock", productId: (await product("Sugar")).id, quantity: 30 }, counted)]);
  expect((await product("Sugar")).stock).toBe(27);
});

it("matches customers by name and never leaves a debt below zero", async () => {
  await send([change(await sale("Sugar", 2, "Mary"))]);
  // The phone made its own id for Mary while it was offline.
  const { results } = await send([change({ do: "payment", customerId: randomUUID(), customer: "mary", amountCents: 50000 })]);
  expect(results[0]).toMatchObject({ status: "saved", notice: expect.stringContaining("KES 320") });
  expect((await listCustomers(db, shop.id)).map((c) => [c.name, c.owedCents])).toEqual([["Mary", 0]]);
});

it("carries out a yes whose answer was lost, once", async () => {
  const asked = await say("sold 3 sugar");
  const yes = change({ do: "answer", actionId: asked.confirmId! });
  expect((await send([yes])).results[0]!.status).toBe("saved");
  expect((await send([yes])).results[0]!.status).toBe("already");
  expect((await product("Sugar")).stock).toBe(17);

  const second = await say("sold 1 sugar");
  await say("yes", { actionId: second.confirmId });
  expect((await send([change({ do: "answer", actionId: second.confirmId! })])).results[0]!.status).toBe("already");
  expect((await product("Sugar")).stock).toBe(16);
});

it("recognises a sentence that reached the server before the connection dropped", async () => {
  const requestId = randomUUID();
  await say("sold 3 sugar", { requestId });
  // The owner heard nothing back, said it again offline, and confirmed it there.
  const sold = change(await sale("Sugar", 3), new Date(), { requestId });
  expect((await send([sold])).results[0]!.status).toBe("saved");
  expect((await send([sold])).results[0]!.status).toBe("already");
  expect((await product("Sugar")).stock).toBe(17);

  const direct = { ...shop, settings: { ...shop.settings, confirm: false } };
  const other = randomUUID();
  await respond(db, direct, { text: "sold 2 sugar", requestId: other });
  expect((await send([change(await sale("Sugar", 2), new Date(), { requestId: other })])).results[0]!.status).toBe("already");
  expect((await product("Sugar")).stock).toBe(15);
});

it("never touches another shop, and says what could not be saved", async () => {
  const stranger = await testShop(db);
  const theirs = await product("Sugar", stranger);
  const { results } = await send([
    change({ do: "sale", lines: [{ productId: theirs.id, quantity: 1, totalCents: 100 }] }),
    change(await sale("Sugar", 1)),
  ]);
  expect(results[0]).toMatchObject({ status: "failed", notice: expect.any(String) });
  expect(results[1]!.status).toBe("saved");
  expect((await product("Sugar", stranger)).stock).toBe(20);

  const mine = change(await sale("Sugar", 1));
  await send([mine]);
  expect((await send([mine], new Date(), stranger)).results[0]!.status).toBe("failed");
});

it("still saves the sale of a product that was removed meanwhile", async () => {
  const sold = change(await sale("Sugar", 2));
  await db.query("update products set archived_at = now() where id = $1", [(await product("Sugar")).id]);
  expect((await send([sold])).results[0]!.status).toBe("saved");
  expect((await getReport(db, shop, "today")).salesCents).toBe(32000);
});
