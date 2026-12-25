import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDemo, signUp } from "@/lib/accounts";
import { respond } from "@/lib/assistant";
import type { Database } from "@/lib/db";
import { readGoods, readSetupAnswer } from "@/lib/language/setup";
import { listProducts } from "@/lib/shop";
import type { Business, Settings } from "@/lib/types";
import { testDb, testShop } from "./helpers";

let db: Database;
beforeAll(async () => { db = await testDb(); });
afterAll(() => db.close());

const empty = async (settings: Partial<Settings> = {}) =>
  (await signUp(db, { shop: "New", owner: "Otieno", login: `${randomUUID()}@example.com`, password: "a long password", settings })) as Business;
const talk = (b: Business) => (text: string, extra = {}) => respond(db, b, { text, ...extra });
const goods = async (b: Business) => (await listProducts(db, b.id)).map((p) => [p.name, p.unit, p.priceCents / 100, p.stock]);

describe("setting up a shop by voice", () => {
  it("asks for one detail at a time and saves each product only after a yes", async () => {
    const b = await empty();
    const say = talk(b);
    expect((await say("Set up my shop")).text).toBe("Let us set up your shop. What do you sell? You can name one product, or several.");
    expect((await say("I sell sugar and cooking oil")).text).toContain("How much is Sugar?");
    expect((await say("160 shillings per packet")).text).toBe("How many packets of Sugar do you have now?");
    const asked = await say("I have twenty");
    expect(asked).toMatchObject({ text: "Add a new product: Sugar, KES 160 per packet, with 20 packets in stock. Shall I save it?", confirmId: expect.any(String) });
    expect(await goods(b)).toEqual([]);
    expect(await say("yes")).toMatchObject({ kind: "saved", expectsAnswer: true, text: "Sugar has been added to your products. How much is Cooking oil? For example, 160 shillings per packet." });
    await say("three hundred and twenty per litre");
    await say("none");
    expect((await say("yes")).text).toContain("What else do you sell?");
    expect(await say("that is all")).toMatchObject({ kind: "answer", expectsAnswer: false, text: expect.stringContaining("with 2 products") });
    expect(await goods(b)).toEqual([["Cooking oil", "litre", 320, 0], ["Sugar", "packet", 160, 20]]);
  });

  it("works in Kiswahili", async () => {
    const b = await empty({ language: "sw" });
    const say = talk(b);
    expect((await say("Niandalie duka")).text).toContain("Unauza nini?");
    expect((await say("Ninauza mafuta ya kupikia na sukari")).text).toContain("Mafuta ya kupikia ni bei gani?");
    expect((await say("shilingi mia tatu kwa lita")).text).toBe("Una lita ngapi za Mafuta ya kupikia sasa?");
    await say("lita kumi");
    expect((await say("ndiyo")).text).toContain("Sukari ni bei gani?");
    expect((await say("ruka")).text).toContain("Unauza nini kingine?");
    expect((await say("nimemaliza")).text).toContain("Duka lako liko tayari");
    expect(await goods(b)).toEqual([["Mafuta ya kupikia", "litre", 300, 10]]);
  });

  it("takes everything in one sentence", async () => {
    const b = await empty();
    await talk(b)("add products");
    expect((await talk(b)("sugar at 160 shillings, 20 packets")).text).toContain("Sugar, KES 160 per packet, with 20 packets");
  });

  it("starts by itself in an empty shop", async () => {
    const b = await empty();
    expect((await talk(b)("sold two sugar")).text).toContain("What do you sell?");
  });

  it("does not save after a no, and carries on", async () => {
    const b = await empty();
    for (const text of ["set up my shop", "bread", "70", "5 loaves"]) await talk(b)(text);
    expect((await talk(b)("no")).text).toBe("I did not save it. What else do you sell?");
    expect(await goods(b)).toEqual([]);
  });

  it("asks again when an answer has no number, and never takes a yes for a name", async () => {
    const b = await empty();
    expect((await talk(b)("set up my shop")).kind).toBe("question");
    expect((await talk(b)("yes")).text).toContain("I did not catch that. What do you sell?");
    await talk(b)("bread");
    expect((await talk(b)("it is cheap")).text).toContain("I did not catch that. How much is Bread?");
  });

  it("lets the owner do something else in the middle", async () => {
    const b = await testShop(db);
    for (const text of ["set up my shop", "tea leaves"]) await talk(b)(text);
    expect((await talk(b)("I sold 2 sugar")).text).toContain("You sold 2 packets of Sugar");
  });

  it("skips products the shop already has", async () => {
    const b = await testShop(db);
    await talk(b)("add products");
    expect((await talk(b)("sugar and salt")).text).toBe("You already have Sugar. How much is Salt? For example, 160 shillings per packet.");
  });

  it("saves once when a yes is sent twice, and does not take it as the next answer", async () => {
    const b = await empty();
    for (const text of ["set up my shop", "bread", "70"]) await talk(b)(text);
    const { confirmId } = await talk(b)("5 loaves");
    await talk(b)("yes", { actionId: confirmId });
    expect((await talk(b)("yes", { actionId: confirmId })).text).toContain("already saved");
    expect(await goods(b)).toEqual([["Bread", "loaf", 70, 5]]);
  });

  it("saves without asking when the owner turned confirmation off", async () => {
    const b = await empty({ confirm: false });
    for (const text of ["set up my shop", "bread", "70"]) await talk(b)(text);
    expect(await talk(b)("5 loaves")).toMatchObject({ kind: "saved", text: expect.stringContaining("What else do you sell?") });
    expect(await goods(b)).toHaveLength(1);
  });
});

describe("reading setup answers", () => {
  it.each([
    ["sugar, bread and milk", ["Sugar", "Bread", "Milk"]],
    ["pakiti za sukari na mkate", ["Sukari", "Mkate"]],
    ["we have some rice", ["Rice"]],
    ["unga wa ngano", ["Unga wa ngano"]],
  ])("%s", (text, names) => expect(readGoods(text).map((g) => g.name)).toEqual(names));

  it("does not guess when two numbers could both be the price", () => {
    expect(readSetupAnswer("price", "160 for 2 packets")).toEqual({ is: "unclear" });
    expect(readSetupAnswer("price", "160 shillings and I have 20 packets")).toMatchObject({ priceCents: 16000, stock: 20 });
  });
});

describe("shortcuts", () => {
  it("sums up the day", async () => {
    const b = await openDemo(db, "en");
    expect((await talk(b)("How is my shop today?")).text).toMatch(/^You have sold KES 4,500 today, from \d+ sales\. Running low: Milk, 7 packets and Soap, 3 bars left\. 2 customers are waiting for an answer\.$/);
    expect((await talk(await openDemo(db, "sw"))("Duka langu linaendeleaje leo?")).text).toContain("Wateja 2 wanasubiri jibu.");
  });

  it("sells one product from the stock page, still asking before saving", async () => {
    const b = await testShop(db);
    const sugar = (await listProducts(db, b.id)).find((p) => p.name === "Sugar")!;
    expect(await talk(b)("Sold Sugar", { quick: { do: "sale", productId: sugar.id } })).toMatchObject({ text: "How many packets of Sugar?", options: ["1", "2", "3", "5"] });
    expect((await talk(b)("2")).text).toContain("You sold 2 packets of Sugar");
    await talk(b)("yes");
    expect((await listProducts(db, b.id)).find((p) => p.name === "Sugar")!.stock).toBe(18);
  });

  it("cannot reach a product of another shop", async () => {
    const [mine, other] = [await testShop(db), await testShop(db)];
    const [product] = await listProducts(db, other.id);
    expect((await talk(mine)("Sold", { quick: { do: "sale", productId: product!.id } })).kind).toBe("problem");
  });
});
