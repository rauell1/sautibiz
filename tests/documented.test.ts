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

const table = readFileSync("README.md", "utf8").split("\n").filter((l) => /^\| [^-]/.test(l)).slice(1, 11).map((l) => l.split("|").map((c) => c.trim()));
const phrases = (lang: Lang) => [
  ...table.map((row) => row[lang === "en" ? 1 : 2]!),
  ...ui(lang).examples,
  ...[...speaker(lang, "KES").help().matchAll(/"([^"]+)"/g)].map((m) => m[1]!),
];

it.each(["en", "sw"] as const)("every phrase we teach people works in the practice shop: %s", async (lang) => {
  expect(table).toHaveLength(10);
  const failed: string[] = [];
  for (const text of phrases(lang)) {
    const reply = await respond(db, await openDemo(db, lang), { text });
    if (reply.kind === "problem") failed.push(`${text} > ${reply.text}`);
  }
  expect(failed).toEqual([]);
});
