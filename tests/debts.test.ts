import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { respond } from "@/lib/assistant";
import type { Database } from "@/lib/db";
import { customerNamed, forgetCustomer, listCustomers, recordDebt, recordPayment } from "@/lib/debts";
import { readDebt } from "@/lib/language/debts";
import { getReport, listHistory, listProducts, voidTransaction } from "@/lib/shop";
import { testDb, testShop } from "./helpers";

const item = (product: string, quantity: number | null) => ({ product, quantity, totalCents: null });
const credit = (customer: string, ...items: ReturnType<typeof item>[]) => ({ intent: "record_sale", customer, items });
const debt = (customer: string, amount: number) => ({ intent: "record_debt", customer, amountCents: amount * 100 });
const payment = (customer: string, amount: number | null) => ({ intent: "record_payment", customer, amountCents: amount === null ? null : amount * 100 });

describe("sentences about debts", () => {
  it.each([
    ["Mary took two packets of sugar on credit", credit("Mary", item("sugar", 2))],
    ["Mary has taken two packets of sugar and a loaf of bread on credit.", credit("Mary", item("sugar", 2), item("bread", 1))],
    ["I sold two sugar to Mama Njeri on credit", credit("Mama Njeri", item("sugar", 2))],
    ["I gave Mary three eggs on credit", credit("Mary", item("eggs", 3))],
    ["I lent Mary Atieno two packets of sugar", credit("Mary Atieno", item("sugar", 2))],
    ["Mary borrowed two packets of sugar", credit("Mary", item("sugar", 2))],
    ["Otieno took sugar and will pay later", credit("Otieno", item("sugar", null))],
    ["Mary amechukua pakiti mbili za sukari kwa deni", credit("Mary", item("sukari", 2))],
    ["Mary amekopa pakiti mbili za sukari na mkate mmoja", credit("Mary", item("sukari", 2), item("mkate", 1))],
    ["nimemkopesha Mary sukari mbili", credit("Mary", item("sukari", 2))],
    ["Nimeuza sukari mbili kwa Mary kwa mkopo", credit("Mary", item("sukari", 2))],
    ["nimemuuzia Mama Njeri pakiti mbili za sukari kwa deni", credit("Mama Njeri", item("sukari", 2))],
    ["Mary owes me 300 shillings", debt("Mary", 300)],
    ["I lent Mary five hundred", debt("Mary", 500)],
    ["Mary ana deni la shilingi mia tatu", debt("Mary", 300)],
    ["namdai Mary mia tatu", debt("Mary", 300)],
    ["Mary amekopa mia mbili", debt("Mary", 200)],
    ["Mary has paid 200", payment("Mary", 200)],
    ["Mama Njeri paid me back two hundred shillings", payment("Mama Njeri", 200)],
    ["Mary paid all her debt", payment("Mary", null)],
    ["I received 200 shillings from Mary", payment("Mary", 200)],
    ["Mary amelipa mia mbili", payment("Mary", 200)],
    ["Mary amelipa deni lake lote", payment("Mary", null)],
    ["nimepokea shilingi mia mbili kutoka kwa Mary", payment("Mary", 200)],
    ["How much does Mary owe me?", { intent: "check_debt", customer: "Mary" }],
    ["What is Mary's debt?", { intent: "check_debt", customer: "Mary" }],
    ["Mary ana deni gani?", { intent: "check_debt", customer: "Mary" }],
    ["namdai Mary kiasi gani", { intent: "check_debt", customer: "Mary" }],
    ["Deni la Mama Njeri ni ngapi?", { intent: "check_debt", customer: "Mama Njeri" }],
    ["Who owes me money?", { intent: "list_debts" }],
    ["who has not paid", { intent: "list_debts" }],
    ["How much do people owe me", { intent: "list_debts" }],
    ["Nani ana deni?", { intent: "list_debts" }],
    ["wadeni wangu ni nani", { intent: "list_debts" }],
    ["Soma madeni yangu", { intent: "list_debts" }],
    ["Mary took two sugar on credit yesterday", { intent: "past_date" }],
  ])("%s", (text, command) => expect(readDebt(text)).toEqual(command));

  it.each([
    "I sold a loaf of bread to Mary", "I paid 200 for transport", "I spent 200 shillings on rent", "nimelipa mia mbili kwa usafiri",
    "Rent paid 5000", "Mary has not paid 200", "Mary hajalipa mia mbili", "I owe the supplier 500", "Mary paid 200 for sugar", "How much is sugar?",
    "Nimeuza pakiti tatu za sukari", "I bought ten sugar", "Received ten packets of sugar", "Read my messages", "yes", "Set up my shop",
  ])("leaves this to the rest of the app: %s", (text) => expect(readDebt(text)).toBeNull());
});

describe("the debt book", () => {
  let db: Database;
  beforeAll(async () => { db = await testDb(); });
  afterAll(() => db.close());

  const talk = async (language: "en" | "sw" = "en", settings = {}) => {
    const shop = await testShop(db, { language, ...settings });
    return {
      shop,
      say: async (text: string) => (await respond(db, shop, { text })).text,
      owed: async () => Object.fromEntries((await listCustomers(db, shop.id)).map((c) => [c.name, c.owedCents / 100])),
      sugar: async () => (await listProducts(db, shop.id)).find((p) => p.name === "Sugar")!.stock,
    };
  };

  it("follows a debt from credit to paid, and changes nothing before the yes", async () => {
    const { shop, say, owed, sugar } = await talk();
    expect(await say("Mary took two packets of sugar on credit")).toBe(
      "Mary takes 2 packets of Sugar on credit. The total is KES 320. Mary is a new name in your debt book. Shall I save it?");
    expect(await owed()).toEqual({});
    expect(await say("yes")).toContain("Mary took 2 packets of Sugar on credit, and now owes you KES 320.");
    expect(await sugar()).toBe(18);
    expect(await say("mary owes me 80 bob")).toBe("Write down that Mary owes you KES 80. Mary will then owe you KES 400. Shall I save it?");
    await say("yes");
    expect(await say("Who owes me money?")).toBe("Customers owe you KES 400: Mary, KES 400.");
    // The goods were sold today, but a debt written down is not a sale.
    expect((await getReport(db, shop, "today")).salesCents).toBe(32000);
    expect(await say("Mary paid 500")).toBe("Mary owes you only KES 400, so nothing was saved.");
    expect(await say("Mary paid 150")).toBe("Mary paid KES 150. That leaves a debt of KES 250. Shall I save it?");
    expect(await say("yes")).toBe("Payment saved. Mary still owes you KES 250.");
    expect(await say("How much does Mary owe?")).toBe("Mary owes you KES 250.");
    expect(await say("Mary paid everything")).toContain("That clears the whole debt.");
    expect(await say("yes")).toBe("Payment saved. Mary owes you nothing now.");
    expect((await getReport(db, shop, "today")).salesCents).toBe(32000);
    expect(await say("Mary paid 10")).toBe("Mary owes you nothing.");
    expect(await say("Brian paid 10")).toContain("no debt under the name Brian");
  });

  it("corrects the debt when an entry is undone, but never below zero", async () => {
    const { shop, say, owed, sugar } = await talk();
    await say("Mary took two packets of sugar on credit"); await say("yes");
    await say("Mary paid 100"); await say("yes");
    const sale = (await listHistory(db, shop.id)).find((e) => e.kind === "sale")!;
    expect(sale).toMatchObject({ customer: "Mary", onCredit: true });
    await expect(db.transaction((tx) => voidTransaction(tx, shop.id, sale.id))).rejects.toMatchObject({ code: "already_paid" });
    expect(await sugar()).toBe(18);
    expect(await say("undo")).toBe("Undo the payment of KES 100 from Mary. Shall I go ahead?");
    await say("yes");
    expect(await owed()).toEqual({ Mary: 320 });
    expect(await say("undo")).toContain("the sale of 2 packets of Sugar to Mary on credit");
    await say("yes");
    expect(await owed()).toEqual({ Mary: 0 });
    expect(await sugar()).toBe(20);
  });

  it("asks which customer, and always asks about a name it is not sure of", async () => {
    const { shop, say, owed } = await talk("en", { confirm: false });
    await say("Mary Atieno owes me 100"); await say("yes");
    await say("Mary Wanjiku owes me 200"); await say("yes");
    const which = await respond(db, shop, { text: "Mary paid 50" });
    expect(which).toMatchObject({ text: "Which Mary do you mean: Mary Wanjiku or Mary Atieno?", options: ["Mary Wanjiku", "Mary Atieno"] });
    expect(await say("Wanjiku")).toBe("Payment saved. Mary Wanjiku still owes you KES 150.");
    // A name heard a little differently is read back, even though this owner saves without asking.
    expect(await say("Mary Wanjiko paid 50")).toContain("Shall I save it?");
    expect(await owed()).toEqual({ "Mary Wanjiku": 150, "Mary Atieno": 100 });
  });

  it("works in Kiswahili", async () => {
    const { say } = await talk("sw");
    expect(await say("Mary amechukua pakiti mbili za sukari kwa deni")).toBe(
      "Mary anachukua pakiti 2 za Sugar kwa deni. Jumla ni KES 320. Mary ni jina jipya kwenye daftari lako la madeni. Nihifadhi?");
    expect(await say("ndiyo")).toContain("sasa anadaiwa KES 320");
    expect(await say("Nani ana deni?")).toBe("Wateja wanadaiwa KES 320: Mary, KES 320.");
    await say("Mary amelipa deni lote");
    expect(await say("ndiyo")).toBe("Malipo yamehifadhiwa. Mary hana deni tena.");
  });

  it("does not take two payments for one debt, and keeps shops apart", async () => {
    const [{ shop }, other] = [await talk(), await talk()];
    const id = await customerNamed(db, shop.id, "Mary");
    expect(await customerNamed(db, shop.id, "mary")).toBe(id);
    await db.transaction((tx) => recordDebt(tx, shop.id, id, 10000, ""));
    const pay = () => db.transaction((tx) => recordPayment(tx, shop.id, id, 10000));
    const results = await Promise.allSettled([pay(), pay()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await listCustomers(db, shop.id))[0]!.owedCents).toBe(0);
    expect(await listCustomers(db, other.shop.id)).toEqual([]);
    await expect(db.transaction((tx) => recordPayment(tx, other.shop.id, id, 100))).rejects.toMatchObject({ code: "not_found" });
    await expect(db.transaction((tx) => forgetCustomer(tx, other.shop.id, id))).rejects.toMatchObject({ code: "not_found" });
    await db.transaction((tx) => forgetCustomer(tx, shop.id, id));
    expect((await listHistory(db, shop.id)).map((e) => e.customer)).toEqual([null, null]);
  });
});
