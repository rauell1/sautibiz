import { afterAll, beforeAll, expect, it } from "vitest";
import { openDemo } from "@/lib/accounts";
import { respond } from "@/lib/assistant";
import type { Database } from "@/lib/db";
import { speaker } from "@/lib/say";
import type { Lang } from "@/lib/types";
import { ui } from "@/lib/ui";
import { readFileSync } from "node:fs";
import { testDb } from "./helpers";

let db: Database;
beforeAll(async () => { db = await testDb(); });
afterAll(() => db.close());

const table = readFileSync("README.md", "utf8").split("\n").filter((l) => /^\| [^-]/.test(l)).slice(1, 16).map((l) => l.split("|").map((c) => c.trim()));
const phrases = (lang: Lang) => [
  ...table.map((row) => row[lang === "en" ? 1 : 2]!),
  ...ui(lang).examples,
  ...[...speaker(lang, "KES").help().matchAll(/"([^"]+)"/g)].map((m) => m[1]!),
];

it.each(["en", "sw"] as const)("every phrase we teach people works in the practice shop: %s", async (lang) => {
  expect(table).toHaveLength(15);
  const failed: string[] = [];
  for (const text of phrases(lang)) {
    const reply = await respond(db, await openDemo(db, lang), { text });
    if (reply.kind === "problem") failed.push(`${text} > ${reply.text}`);
  }
  expect(failed).toEqual([]);
});

it("the demo script gives the amounts it promises", async () => {
  const shop = await openDemo(db, "en");
  const say = async (text: string) => (await respond(db, shop, { text })).text;
  await say("I have sold three packets of sugar and two litres of cooking oil");
  await say("Yes");
  expect(await say("How many packets of sugar do I have remaining?")).toContain("17");
  expect(await say("How much have I sold today?")).toContain("KES 5,620");
  expect(await say("Mary took two packets of sugar on credit")).toContain("new name");
  await say("Yes");
  expect(await say("Who owes me money?")).toBe("Customers owe you KES 1,210: Mama Njeri, KES 650, Mary, KES 320 and Otieno, KES 240.");
  expect((await respond(db, shop, { text: "I sold two hundred sugar" })).kind).toBe("problem");
  expect(await say("Undo")).toContain("Mary on credit");
  await say("Yes");
  expect(await say("Who owes me money?")).toContain("KES 890");
});
