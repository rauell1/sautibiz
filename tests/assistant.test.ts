import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDemo } from "@/lib/accounts";
import { respond } from "@/lib/assistant";
import type { Database } from "@/lib/db";
import { getReport, getWeekSales, listHistory, listProducts } from "@/lib/shop";
import type { Business } from "@/lib/types";
import { testDb, testShop } from "./helpers";

let db: Database;
beforeAll(async () => { db = await testDb(); });
afterAll(() => db.close());

const talk = (b: Business) => (text: string, extra = {}) => respond(db, b, { text, ...extra });
const stock = async (b: Business, name: string) => (await listProducts(db, b.id)).find((p) => p.name === name)!.stock;

describe("recording a sale", () => {
  it("reads it back, saves on yes, and updates stock and totals", async () => {
    const b = await testShop(db);
    const say = talk(b);
    const asked = await say("I have sold three packets of sugar and two litres of cooking oil.");
    expect(asked.text).toBe("You sold 3 packets of Sugar and 2 litres of Cooking oil. The total is KES 1,120. Shall I save it?");
    expect(asked.confirmId).toBeTruthy();
    expect(await stock(b, "Sugar")).toBe(20);

    const saved = await say("yes");
    expect(saved).toMatchObject({ kind: "saved", expectsAnswer: false });
    expect(saved.text).toContain("Your sale has been recorded.");
    expect(await stock(b, "Sugar")).toBe(17);
    expect((await say("How many packets of sugar do I have remaining?")).text).toBe("You have 17 packets of Sugar remaining.");
    expect((await say("How much have I sold today?")).text).toContain("KES 1,120, from 1 sale.");
  });

  it("asks aloud in fewer words, with the same goods and total", async () => {
    const en = talk(await testShop(db));
    expect((await en("sold 2 sugar")).aloud).toBe("2 Sugar, KES 320. Save it?");
    // An unanswered sale that is dropped must be heard too.
    const second = await en("sold 3 sugar and 2 cooking oil");
    expect(second.aloud).toBe(`${second.text.split(" You sold")[0]} 3 Sugar and 2 Cooking oil, KES 1,120. Save it?`);
    // Without its unit, part of one would be hard to understand.
    expect((await en("sold 1.5 litres of cooking oil")).aloud).toContain("1.5 litres of Cooking oil, KES 480. Save it?");
    // Everything else is read as it is written, and so is a sale that adds to a debt.
    expect((await en("Mary took two sugar on credit")).aloud).toBeUndefined();
    expect((await en("how much is cooking oil")).aloud).toBeUndefined();
    const sw = talk(await testShop(db, { language: "sw" }));
    expect((await sw("Nimeuza sukari mbili")).aloud).toBe("Sugar 2, KES 320. Nihifadhi?");
  });

  it("changes nothing on no", async () => {
    const b = await testShop(db);
    await talk(b)("sold 2 sugar");
    expect((await talk(b)("no")).text).toBe("Cancelled. Nothing was changed.");
    expect((await talk(b)("yes")).text).toBe("Nothing is waiting for an answer.");
    expect(await stock(b, "Sugar")).toBe(20);
  });

  it("saves once when yes is repeated or pressed at the same time", async () => {
    const b = await testShop(db);
    const { confirmId } = await talk(b)("sold 2 sugar");
    await Promise.all([1, 2, 3].map(() => talk(b)("yes", { actionId: confirmId })));
    expect((await talk(b)("yes")).text).toContain("already saved");
    expect(await stock(b, "Sugar")).toBe(18);
  });

  it("saves once when the phone sends the same request again", async () => {
    const b = await testShop(db, { confirm: false });
    const requestId = randomUUID();
    expect((await talk(b)("sold 2 sugar", { requestId })).kind).toBe("saved");
    expect((await talk(b)("sold 2 sugar", { requestId })).text).toContain("already saved");
    expect(await stock(b, "Sugar")).toBe(18);
  });

  it("refuses to sell more than there is", async () => {
    const b = await testShop(db);
    expect(await talk(b)("sold 50 sugar")).toMatchObject({ kind: "problem", text: expect.stringContaining("You only have 20 packets") });
    expect(await listHistory(db, b.id)).toEqual([]);
  });

  it("checks stock again at the moment of saving", async () => {
    const b = await testShop(db);
    await talk(b)("sold 15 sugar");
    await db.query("update products set stock = 3 where business_id = $1 and name = 'Sugar'", [b.id]);
    expect((await talk(b)("yes")).text).toContain("You only have 3 packets");
    expect(await stock(b, "Sugar")).toBe(3);
    expect(await listHistory(db, b.id)).toEqual([]);
  });

  it("saves nothing when one product in the list is unknown", async () => {
    const b = await testShop(db);
    expect((await talk(b)("sold 2 sugar and 3 cement")).text).toContain('could not find "cement"');
    expect(await stock(b, "Sugar")).toBe(20);
  });

  it("uses the agreed price", async () => {
    const b = await testShop(db);
    expect((await talk(b)("I sold two sugar for 300 shillings")).text).toContain("KES 300");
  });
});

describe("conversation", () => {
  it("asks which product, then how many", async () => {
    const b = await testShop(db);
    const which = await talk(b)("I sold bread");
    expect(which.options).toEqual(["Brown bread", "White bread"]);
    expect((await talk(b)("brown")).text).toBe("How many loaves of Brown bread?");
    expect((await talk(b)("two")).text).toContain("You sold 2 loaves of Brown bread. The total is KES 160.");
    expect((await talk(b)("yes")).kind).toBe("saved");
    expect(await stock(b, "Brown bread")).toBe(4);
  });

  it("keeps a sale waiting while answering a question", async () => {
    const b = await testShop(db);
    await talk(b)("sold 2 sugar");
    const middle = await talk(b)("how much is cooking oil");
    expect(middle.text).toBe("Cooking oil costs KES 320 per litre. Your earlier request is still waiting. Shall I save it?");
    expect((await talk(b)("yes")).kind).toBe("saved");
  });

  it("says so when a new change replaces an unanswered one", async () => {
    const b = await testShop(db);
    await talk(b)("sold 2 sugar");
    expect((await talk(b)("sold 3 sugar")).text).toMatch(/^I did not save the earlier request/);
    await talk(b)("yes");
    expect(await stock(b, "Sugar")).toBe(17);
  });

  it("always asks about an uncertain match, even when asking is turned off", async () => {
    const b = await testShop(db, { confirm: false });
    expect((await talk(b)("sold 2 sugat")).kind).toBe("question");
    expect((await talk(b)("sold 2 sugar")).kind).toBe("saved");
  });

  it("works in Kiswahili", async () => {
    const b = await testShop(db, { language: "sw" });
    expect((await talk(b)("Nimeuza pakiti tatu za sukari na lita mbili za mafuta")).text).toBe(
      "Umeuza pakiti 3 za Sugar na lita 2 za Cooking oil. Jumla ni KES 1,120. Nihifadhi?");
    expect((await talk(b)("ndiyo")).text).toContain("Mauzo yamehifadhiwa.");
    expect(await stock(b, "Sugar")).toBe(17);
  });
});

describe("other changes", () => {
  it("adds stock, records expenses, changes prices and adds products", async () => {
    const b = await testShop(db, { confirm: false });
    expect((await talk(b)("add 10 packets of sugar")).text).toContain("You now have 30 packets of Sugar");
    expect((await talk(b)("I spent 500 shillings on transport")).text).toBe("Expense of KES 500 recorded.");
    expect((await talk(b)("change the price of sugar to 170")).text).toBe("Sugar now costs KES 170.");
    expect((await talk(b)("add product soap at 50 shillings with 3 bars")).kind).toBe("saved");
    expect((await talk(b)("add product soap at 50 shillings")).text).toContain("already have");
    expect((await talk(b)("what is running low")).text).toBe("You need to restock: Soap, 3 bars left.");
  });

  it("undoes the last entry and restores stock", async () => {
    const b = await testShop(db);
    await talk(b)("sold 4 sugar");
    await talk(b)("yes");
    expect((await talk(b)("undo")).text).toBe("Undo the sale of 4 packets of Sugar, KES 640. Shall I go ahead?");
    await talk(b)("yes");
    expect(await stock(b, "Sugar")).toBe(20);
    expect((await getReport(db, b, "today")).salesCents).toBe(0);
    expect((await talk(b)("undo")).text).toBe("There is nothing to undo.");
  });

  it("will not undo a delivery that was already sold", async () => {
    const b = await testShop(db, { confirm: false });
    await talk(b)("add 10 sugar");
    await db.query("update products set stock = 5 where business_id = $1 and name = 'Sugar'", [b.id]);
    await talk(b)("undo");
    expect((await talk(b)("yes")).text).toContain("cannot undo");
    expect(await stock(b, "Sugar")).toBe(5);
    expect((await listHistory(db, b.id))[0]!.voided).toBe(false);
  });
});

describe("reports", () => {
  it("estimates profit and says when a buying cost is missing", async () => {
    const b = await testShop(db, { confirm: false });
    await talk(b)("sold 2 sugar and 1 white bread");
    await talk(b)("spent 20 on airtime");
    const report = await getReport(db, b, "today");
    expect(report).toMatchObject({ salesCents: 39000, expensesCents: 2000, profitCents: 39000 - 27000 - 2000, missingCost: ["White bread"] });
    const { text } = await talk(b)("Give me my business report");
    for (const part of ["KES 390", "KES 20", "White bread", "Current stock"]) expect(text).toContain(part);
  });

  it("starts the practice shop with the figures from the brief", async () => {
    const b = await openDemo(db, "en");
    expect((await talk(b)("How much have I sold today?")).text).toContain("KES 4,500");
    expect(await stock(b, "Sugar")).toBe(20);
    expect((await getReport(db, b, "yesterday")).saleCount).toBe(1);
  });

  it("counts each of the last seven days once, without undone sales", async () => {
    const b = await testShop(db, { confirm: false });
    await talk(b)("sold 2 sugar");
    const day = async (ago: string) =>
      db.query("insert into transactions (id, business_id, kind, note, total_cents, created_at) values (gen_random_uuid(), $1, 'sale', '', 5000, now() - $2::interval)", [b.id, ago]);
    await day("6 days");
    await day("7 days");
    const week = await getWeekSales(db, b);
    expect(week.map((d) => d.salesCents)).toEqual([5000, 0, 0, 0, 0, 0, 32000]);
    expect(Date.parse(week[6]!.date) - Date.parse(week[0]!.date)).toBe(6 * 86_400_000);
    await talk(b)("undo");
    await talk(b)("yes");
    expect((await getWeekSales(db, b))[6]!.salesCents).toBe(0);
  });
});

describe("separate shops", () => {
  it("cannot answer another shop's question", async () => {
    const a = await testShop(db);
    const other = await testShop(db);
    const { confirmId } = await talk(a)("sold 2 sugar");
    expect((await talk(other)("yes", { actionId: confirmId })).text).toBe("Nothing is waiting for an answer.");
    expect(await stock(a, "Sugar")).toBe(20);
  });
});
