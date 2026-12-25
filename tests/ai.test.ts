import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db";
import { listProducts } from "@/lib/shop";
import { testDb, testShop } from "./helpers";

/** A stand-in for the Claude API: it records each request and returns the reply a test sets. */
let server: Server;
let db: Database;
let requests: { model: string; output_config: { format: { type: string } }; messages: { content: string }[] }[] = [];
let answer: { status: number; stop?: string; body?: object } = { status: 200 };

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      requests.push(JSON.parse(raw));
      res.writeHead(answer.status, { "Content-Type": "application/json", "x-should-retry": "false" });
      res.end(JSON.stringify(answer.status === 200
        ? { id: "msg_1", type: "message", role: "assistant", model: "m", stop_reason: answer.stop ?? "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: JSON.stringify(answer.body) }] }
        : { type: "error", error: { type: "api_error", message: "down" } }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  vi.stubEnv("AI_DAILY_LIMIT", "3");
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = await testDb();
});
const cloudflare = Symbol.for("__cloudflare-context__");
afterEach(() => { delete (globalThis as any)[cloudflare]; });
afterAll(async () => { server.close(); vi.unstubAllEnvs(); await db.close(); });

it("uses Claude's reading, and the built-in parser when Claude fails or the daily limit is reached", async () => {
  const { interpret } = await import("@/lib/ai");
  const shop = await testShop(db);
  const products = await listProducts(db, shop.id);
  const nothing = { items: [], product: null, unit: null, quantity: null, amount: null, note: null, period: null, customer: null, on_credit: null };

  answer = { status: 200, body: { ...nothing, intent: "record_sale", items: [{ product: "Sugar", quantity: 2, line_total: null }] } };
  expect(await interpret(db, shop, "Mary took a couple of sugars", products)).toEqual({
    intent: "record_sale", items: [{ product: "Sugar", quantity: 2, totalCents: null }] });
  expect(requests[0]!.output_config.format.type).toBe("json_schema");
  expect(requests[0]!.messages[0]!.content).toContain("Cooking oil (also called: mafuta)");

  answer = { status: 200, stop: "refusal", body: {} };
  expect(await interpret(db, shop, "undo", products)).toEqual({ intent: "undo" });
  answer = { status: 500 };
  expect(await interpret(db, shop, "help", products)).toEqual({ intent: "help" });

  const before = requests.length;
  expect(await interpret(db, shop, "read my messages", products)).toEqual({ intent: "read_messages" });
  expect(requests.length).toBe(before);
});

it("uses Workers AI without a Claude key, then its second model, then the built-in parser", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("AI_DAILY_LIMIT", "10");
  const { interpret } = await import("@/lib/ai");
  const shop = await testShop(db);
  const other = await testShop(db);
  const products = await listProducts(db, shop.id);
  const calls: { model: string; input: any }[] = [];
  let working = 1;
  let heard = { intent: "record_sale", items: [{ product: "Sugar", quantity: 5, line_total: null }], product: null, unit: null, quantity: null, amount: null, note: null, period: null, customer: null, on_credit: null };
  (globalThis as any)[cloudflare] = {
    ctx: {},
    env: { AI: { run: async (model: string, input: any) => {
      calls.push({ model, input });
      if (calls.length < working) throw new Error("5007: No such model");
      return { choices: [{ message: { content: JSON.stringify(heard) } }] };
    } } },
  };
  const sale = { intent: "record_sale", items: [{ product: "Sugar", quantity: 5, totalCents: null }] };
  expect(await interpret(db, shop, "mteja amechukua sukari tano", products)).toEqual(sale);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.input.response_format.json_schema.schema.properties.intent.enum).toContain("record_sale");

  calls.length = 0; working = 2;
  expect(await interpret(db, shop, "mteja amechukua sukari tano", products)).toEqual(sale);
  expect(calls[1]!.model).not.toBe(calls[0]!.model);

  calls.length = 0; working = 99;
  expect(await interpret(db, shop, "nimeuza sukari mbili", products)).toMatchObject({ intent: "record_sale", items: [{ quantity: 2 }] });
  expect(calls).toHaveLength(2);

  // When the AI gives up, the parser may answer a question but may not record anything.
  calls.length = 0; working = 1; heard = { ...heard, intent: "unknown", items: [] };
  expect(await interpret(db, other, "jana nilipata faida gani", products)).toEqual({ intent: "sales_summary", period: "yesterday" });
  expect(await interpret(db, other, "nimeuza sukari mbili", products)).toEqual({ intent: "unknown" });
  heard = { ...heard, intent: "past_date" };
  expect(await interpret(db, other, "jana nilipata faida gani", products)).toEqual({ intent: "sales_summary", period: "yesterday" });
});
