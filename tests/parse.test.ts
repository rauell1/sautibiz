import { describe, expect, it } from "vitest";
import { matchProduct, productsMentioned } from "@/lib/language/match";
import { tokenize } from "@/lib/language/numbers";
import { pickHeard } from "@/components/hints";
import { readDebt } from "@/lib/language/debts";
import { parseCommand, readDecision } from "@/lib/language/parse";

const value = (text: string) => tokenize(text).filter((t) => t.value !== undefined).map((t) => t.value);

describe("spoken numbers", () => {
  it.each([
    ["three", 3], ["twenty-five", 25], ["one hundred and fifty", 150], ["one fifty", 150], ["a hundred", 100],
    ["two thousand five hundred", 2500], ["4,500", 4500], ["two and a half", 2.5], ["half", 0.5], ["a dozen", 12],
    ["2 thousand", 2000], ["tatu", 3], ["kumi na tano", 15], ["ishirini na tano", 25], ["mia mbili", 200],
    ["mia mbili na hamsini", 250], ["elfu moja mia tano", 1500], ["elfu kumi na tano", 15000], ["mbili na nusu", 2.5],
    ["mia", 100], ["elfu mbili", 2000], ["nusu", 0.5], ["0.5", 0.5],
  ])("reads %s", (text, expected) => expect(value(text)).toEqual([expected]));

  it("keeps separate numbers apart", () => {
    expect(value("three sugar and two oil")).toEqual([3, 2]);
    expect(value("sukari tatu na mafuta mbili")).toEqual([3, 2]);
  });
});

const item = (product: string, quantity: number | null, total: number | null = null) => ({
  product, quantity, totalCents: total === null ? null : total * 100,
});

describe("commands", () => {
  it.each([
    ["I have sold three packets of sugar and two litres of cooking oil.", { intent: "record_sale", items: [item("sugar", 3), item("cooking oil", 2)] }],
    ["sold 2 sugar, 1 bread and 4 eggs", { intent: "record_sale", items: [item("sugar", 2), item("bread", 1), item("eggs", 4)] }],
    ["I sold two packets of sugar for 300 shillings", { intent: "record_sale", items: [item("sugar", 2, 300)] }],
    ["sold 2 sugar at 150 each", { intent: "record_sale", items: [item("sugar", 2, 300)] }],
    ["I sold a loaf of bread to Mary", { intent: "record_sale", items: [item("bread", 1)] }],
    ["I sold sugar", { intent: "record_sale", items: [item("sugar", null)] }],
    ["Nimeuza pakiti tatu za sukari na lita mbili za mafuta", { intent: "record_sale", items: [item("sukari", 3), item("mafuta", 2)] }],
    ["nimeuza pakiti kumi na tano za sukari", { intent: "record_sale", items: [item("sukari", 15)] }],
    ["nimeuza sukari mbili kwa shilingi mia tatu", { intent: "record_sale", items: [item("sukari", 2, 300)] }],
    ["Add 20 packets of sugar", { intent: "add_stock", items: [item("sugar", 20)] }],
    ["add ten more loaves of bread to stock", { intent: "add_stock", items: [item("bread", 10)] }],
    ["ongeza pakiti ishirini za sukari", { intent: "add_stock", items: [item("sukari", 20)] }],
    ["I spent 1,200 shillings on transport", { intent: "record_expense", amountCents: 120000, note: "transport" }],
    ["nimetumia shilingi mia tano kwa usafiri", { intent: "record_expense", amountCents: 50000, note: "usafiri" }],
    ["change the price of sugar to 170", { intent: "set_price", product: "sugar", priceCents: 17000 }],
    ["badilisha bei ya sukari iwe 170", { intent: "set_price", product: "sukari", priceCents: 17000 }],
    ["set sugar stock to 20", { intent: "set_stock", product: "sugar", quantity: 20 }],
    ["add a new product called soap at 50 shillings with 10 bars", { intent: "add_product", name: "Soap", unit: "bar", priceCents: 5000, stock: 10 }],
    ["How much have I sold today?", { intent: "sales_summary", period: "today" }],
    ["how much did I make this week", { intent: "sales_summary", period: "week" }],
    ["nimeuza kiasi gani leo", { intent: "sales_summary", period: "today" }],
    ["mauzo ya jana", { intent: "sales_summary", period: "yesterday" }],
    ["How many packets of sugar do I have remaining?", { intent: "check_stock", product: "sugar" }],
    ["nina pakiti ngapi za sukari", { intent: "check_stock", product: "sukari" }],
    ["how much is cooking oil", { intent: "check_price", product: "cooking oil" }],
    ["bei ya mafuta ni gani", { intent: "check_price", product: "mafuta" }],
    ["Which products are running low?", { intent: "low_stock" }],
    ["what do I need to restock", { intent: "low_stock" }],
    ["What is my best selling product this month?", { intent: "best_sellers", period: "month" }],
    ["Give me my business report.", { intent: "report", period: "today" }],
    ["nipe ripoti ya biashara", { intent: "report", period: "today" }],
    ["undo the last sale", { intent: "undo" }],
    ["read my messages", { intent: "read_messages" }],
    ["help", { intent: "help" }],
  ])("understands: %s", (text, expected) => expect(parseCommand(text)).toEqual(expected));

  it.each(["I did not sell three sugar", "sijauza sukari tatu", "the weather is nice", "I sold", ""])(
    "does not act on: %s",
    (text) => expect(parseCommand(text)).toEqual({ intent: "unknown" }),
  );
  it("does not record yesterday's sale as today's", () =>
    expect(parseCommand("yesterday I sold 3 sugar")).toEqual({ intent: "past_date" }));
});

describe("yes and no", () => {
  it.each(["yes", "Yes, save it.", "ndiyo", "sawa", "OK"])("%s is a yes", (t) => expect(readDecision(t)).toBe("yes"));
  it.each(["no", "Cancel.", "hapana", "No, cancel"])("%s is a no", (t) => expect(readDecision(t)).toBe("no"));
  it.each(["yes I sold three sugar", "no it was four", "sugar"])("%s is neither", (t) => expect(readDecision(t)).toBeNull());
});

describe("product matching", () => {
  const shop = [
    { name: "White sugar", aliases: ["sukari nyeupe"] },
    { name: "Brown sugar", aliases: [] },
    { name: "Cooking oil", aliases: ["mafuta"] },
    { name: "Eggs", aliases: ["mayai"] },
  ];
  const names = (text: string) => matchProduct(text, shop).products.map((p) => p.name);
  it("asks when several fit", () => expect(names("sugar")).toEqual(["White sugar", "Brown sugar"]));
  it("accepts part of a name", () => expect(names("oil")).toEqual(["Cooking oil"]));
  it("uses other names", () => expect(names("mafuta")).toEqual(["Cooking oil"]));
  it("accepts singular for plural", () => expect(names("egg")).toEqual(["Eggs"]));
  it("is unsure about a near miss", () =>
    expect(matchProduct("cooking oyl", shop)).toMatchObject({ sure: false, products: [{ name: "Cooking oil" }] }));
  it("finds nothing for a stranger", () => expect(names("cement")).toEqual([]));
  it("finds products inside a message", () =>
    expect(productsMentioned("Hi, do you have cooking oil and brown sugar available?", shop).map((p) => p.name)).toEqual(["Brown sugar", "Cooking oil"]));
});

/* What a real phone heard when the owner spoke to it. */
describe("speech from a real phone", () => {
  const names = ["Sugar", "sukari", "Milk", "maziwa", "Bread", "mkate"];
  const understood = (...guesses: string[]) => {
    const heard = pickHeard(guesses, names);
    return readDebt(heard) ?? parseCommand(heard);
  };
  const sale = (product: string, quantity: number) => ({ intent: "record_sale", items: [{ product, quantity, totalCents: null }] });
  it("prefers a guess that makes sense", () =>
    expect(understood("salt to Sugar", "sold to Sugar", "sold two sugar")).toEqual(sale("sugar", 2)));
  it("keeps the likeliest guess when several make sense", () =>
    expect(pickHeard(["sold two sugar", "sold ten sugar"], names)).toBe("sold two sugar"));
  it("keeps a yes", () => expect(pickHeard(["yes", "yes sir"], names)).toBe("yes"));
  it.each([
    [["mimosa maziwa mawili", "nimeza maziwa mawili", "limousa maziwa mawili"]],
    [["nime uza maziwa mawili", "nimezuza maziwa mawili", "nimeza maziwa mawili"]],
  ])("hears a sale of milk in %s", (guesses) => expect(understood(...guesses)).toEqual(sale("maziwa", 2)));
  it.each([
    [["nimetumia shilingi miyambili kwa usafiri", "nimetumia shilingi miambili kwa usafiri"], "usafiri"],
    [["nimetumia shilingi mi ambili kwa usafiri"], "usafiri"],
    [["nimetomia shilingi miyambili kwa wasafiri", "nimetomia shilingi miyambili kwa osafiri"], "wasafiri"],
  ])("hears two hundred shillings in %s", (guesses, note) =>
    expect(understood(...guesses)).toEqual({ intent: "record_expense", amountCents: 20000, note }));
  it("hears who owes money", () =>
    expect(understood("Nani anadeni language", "Nanny and adeni language", "Nani anadeni langu")).toEqual({ intent: "list_debts" }));
  it("does not take a vague word for a product", () => {
    expect(understood("I would want to buy something")).toEqual({ intent: "unknown" });
    expect(understood("nimeuza kitu")).toEqual({ intent: "unknown" });
  });
});
