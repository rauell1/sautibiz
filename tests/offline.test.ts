import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { openDemo } from "@/lib/accounts";
import { respond } from "@/lib/assistant";
import { migrate, openEmbedded, type Database } from "@/lib/db";
import { listCustomers } from "@/lib/debts";
import { getReport, listHistory, listProducts } from "@/lib/shop";
import { takeSnapshot } from "@/lib/snapshot";
import { Change, syncChanges } from "@/lib/sync";
import type { Business } from "@/lib/types";
import { openOfflineShop } from "@/offline/shop";
import type { Waiting } from "@/offline/store";
import { testDb } from "./helpers";

let server: Database;
let shop: Business;
let queue: Waiting[];
const phones: Database[] = [];
beforeAll(async () => { server = await testDb(); });
afterAll(async () => { await Promise.all([server, ...phones].map((db) => db.close())); });
beforeEach(async () => { shop = await openDemo(server, "en"); queue = []; });

/** Goes through JSON, as the real copy does. */
async function phone(savedAt = Date.now()) {
  const db = await openEmbedded();
  phones.push(db);
  await migrate(db);
  const snapshot = JSON.parse(JSON.stringify(await takeSnapshot(server, shop)));
  return openOfflineShop(db, { snapshot, savedAt }, queue, async (more) => { queue.push(...more); });
}
const send = () => syncChanges(server, shop, { sentAt: new Date().toISOString(), changes: queue.map((c) => Change.parse(JSON.parse(JSON.stringify(c)))) });
const stateOf = async (db: Database) => ({
  stock: (await listProducts(db, shop.id)).map((p) => [p.name, p.stock, p.priceCents]),
  debts: (await listCustomers(db, shop.id)).map((c) => [c.name, c.owedCents]),
  today: await getReport(db, shop, "today").then((r) => [r.salesCents, r.saleCount, r.expensesCents, r.profitCents]),
});

it("answers the same questions with the same words as the server", async () => {
  const offline = await phone();
  for (const text of [
    "How much have I sold today?", "What is running low?", "Who owes me money?", "Give me my business report",
    "How many packets of sugar are left?", "What sells best this week?", "How much did I sell this month?",
  ]) {
    expect((await offline.ask({ text })).text, text).toBe((await respond(server, shop, { text })).text);
  }
  expect(queue).toEqual([]);
});

it("brings a whole day of offline work to the server unchanged", async () => {
  let offline = await phone();
  const say = async (text: string) => offline.ask({ text });
  for (const text of [
    "sold 3 sugar and 2 cooking oil", "Mary took two packets of sugar on credit", "I spent 200 shillings on transport",
    "Mama Njeri has paid 200", "add ten loaves of bread", "change the price of sugar to 170", "set milk stock to 9",
    "Add product candles at 20 shillings",
  ]) {
    expect((await say(text)).kind, text).toBe("question");
    expect((await say("yes")).kind, text).toBe("saved");
  }
  await say("sold 1 sugar");
  await say("yes");
  await say("undo");
  await say("yes");
  expect(queue).toHaveLength(10);
  expect(queue[0]!.about).toMatch(/^You sold .*\d\.$/);

  // The app is closed and opened again, still without internet.
  const before = await stateOf(offline.db);
  offline = await phone();
  expect(await stateOf(offline.db)).toEqual(before);

  const { results } = await send();
  expect(results.map((r) => r.status)).toEqual(Array(10).fill("saved"));
  expect(await stateOf(server)).toEqual(before);
});

it("does not lose or repeat a change when nothing is confirmed", async () => {
  const offline = await phone();
  await offline.ask({ text: "sold 3 sugar" });
  await offline.ask({ text: "no" });
  expect(queue).toEqual([]);
});

it("undoes an entry from the history", async () => {
  const offline = await phone();
  const [entry] = await listHistory(offline.db, shop.id);
  await offline.undo(entry!.id);
  await send();
  expect((await listHistory(server, shop.id)).find((e) => e.id === entry!.id)!.voided).toBe(true);
});

it("does not trust a clock from before the copy was made", async () => {
  const offline = await phone(Date.now() + 3_600_000);
  await offline.ask({ text: "sold 3 sugar" });
  await offline.ask({ text: "yes" });
  expect(Date.parse(queue[0]!.at)).toBeGreaterThan(Date.now() + 3_500_000);
});

it("says that customer messages need the internet", async () => {
  expect((await (await phone()).ask({ text: "Read my messages" })).text).toContain("need the internet");
});

it.each([
  ["en", ["sold 2 sugar", "add 10 bread", "I spent 200 on transport", "change the price of sugar to 170", "Mary took two packets of sugar on credit", "Mama Njeri has paid 200", "undo"], /\b(saved|recorded|updated)\b/i],
  ["sw", ["nimeuza sukari 2", "ongeza mikate kumi", "nimetumia shilingi mia mbili kwa usafiri", "badilisha bei ya sukari iwe 170", "Mary amechukua pakiti mbili za sukari kwa deni", "Mama Njeri amelipa mia mbili", "tengua"], /imehifadhiwa|yamehifadhiwa|imesasishwa/i],
] as const)("never says that something is saved before the server has it: %s", async (lang, sentences, saved) => {
  shop = await openDemo(server, lang);
  const offline = await phone();
  for (const text of sentences) {
    expect((await offline.ask({ text })).expectsAnswer, text).toBe(true);
    const answer = await offline.ask({ text: lang === "en" ? "yes" : "ndiyo" });
    expect(answer.kind, text).toBe("saved");
    expect(answer.text, text).toContain(lang === "en" ? "Kept on this phone, waiting to be sent." : "Iko kwenye simu hii, inasubiri kutumwa.");
    expect(answer.text, text).not.toMatch(saved);
  }
  expect(queue).toHaveLength(sentences.length);
});
