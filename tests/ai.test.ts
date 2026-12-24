import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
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
afterAll(async () => { server.close(); vi.unstubAllEnvs(); await db.close(); });

it("uses Claude's reading, and the built-in parser when Claude fails or the daily limit is reached", async () => {
  const { interpret } = await import("@/lib/ai");
  const shop = await testShop(db);
  const products = await listProducts(db, shop.id);
  const nothing = { items: [], product: null, unit: null, quantity: null, amount: null, note: null, period: null };

  answer = { status: 200, body: { ...nothing, intent: "record_sale", items: [{ product: "Sugar", quantity: 2, line_total: null }] } };
  expect(await interpret(db, shop, "Mary took a couple of sugars", products)).toEqual({
    intent: "record_sale", items: [{ product: "Sugar", quantity: 2, totalCents: null }] });
  expect(requests[0]!.output_config.format.type).toBe("json_schema");
  expect(requests[0]!.messages[0]!.content).toContain("Cooking oil / mafuta");

  answer = { status: 200, stop: "refusal", body: {} };
  expect(await interpret(db, shop, "undo", products)).toEqual({ intent: "undo" });
  answer = { status: 500 };
  expect(await interpret(db, shop, "help", products)).toEqual({ intent: "help" });

  const before = requests.length;
  expect(await interpret(db, shop, "read my messages", products)).toEqual({ intent: "read_messages" });
  expect(requests.length).toBe(before);
});
