import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { businessForToken, endSession, logIn, openDemo, startSession } from "@/lib/accounts";
import { Heard, toCommand } from "@/lib/ai";
import { respond } from "@/lib/assistant";
import type { Database } from "@/lib/db";
import { listMessages, receiveMessage, sendReply } from "@/lib/messages";
import { readWebhook, signatureIsValid } from "@/lib/whatsapp";
import { testDb, testShop } from "./helpers";

let db: Database;
beforeAll(async () => { db = await testDb(); });
afterAll(() => db.close());

const from = (body: string, externalId?: string) => ({ channel: "practice" as const, name: "Brian", phone: "", body, externalId });

describe("customer messages", () => {
  it("drafts a reply from real stock and waits for approval", async () => {
    const b = await testShop(db);
    await receiveMessage(db, b, from("Do you have cooking oil available, and how much is it?"));
    const [message] = await listMessages(db, b.id, "waiting");
    expect(message!.draft).toBe("Hello! Yes, we have Cooking oil at KES 320 per litre. You are welcome to visit us!");
    expect((await respond(db, b, { text: "read my messages" })).text).toContain("Brian wrote:");
    expect((await respond(db, b, { text: "yes" })).text).toBe("Your reply to Brian has been sent.");
    expect(await listMessages(db, b.id, "waiting")).toEqual([]);
  });

  it("answers routine questions by itself only when allowed", async () => {
    const b = await testShop(db, { autoReply: true });
    await receiveMessage(db, b, from("How much is sugar?"));
    for (const body of ["Can I get 50 packets of sugar on credit?", "Is the sugar price lower if you deliver?", "Hello", "The sugar was bad"]) {
      await receiveMessage(db, b, from(body));
    }
    expect((await listMessages(db, b.id, "handled")).map((m) => m.body)).toEqual(["How much is sugar?"]);
    expect(await listMessages(db, b.id, "waiting")).toHaveLength(4);
  });

  it("stores a repeated delivery once and sends one reply", async () => {
    const b = await testShop(db);
    const id = `wamid.${b.id}`;
    await receiveMessage(db, b, from("Sugar price?", id));
    await receiveMessage(db, b, from("Sugar price?", id));
    const waiting = await listMessages(db, b.id, "waiting");
    expect(waiting).toHaveLength(1);
    const results = await Promise.all([1, 2].map(() => sendReply(db, b.id, waiting[0]!.id, "Hi")));
    expect(results.sort()).toEqual(["gone", "sent"]);
  });

  it("keeps the message waiting when WhatsApp cannot be reached", async () => {
    const b = await testShop(db);
    await receiveMessage(db, b, { ...from("Sugar price?"), channel: "whatsapp", phone: "254700000000" });
    const [m] = await listMessages(db, b.id, "waiting");
    expect(await sendReply(db, b.id, m!.id, "Hi")).toBe("failed");
    expect(await listMessages(db, b.id, "waiting")).toHaveLength(1);
  });
});

describe("WhatsApp webhook", () => {
  it("accepts only Meta's signature", () => {
    const good = `sha256=${createHmac("sha256", "secret").update("{}").digest("hex")}`;
    expect(signatureIsValid("{}", good, "secret")).toBe(true);
    expect(signatureIsValid("{ }", good, "secret")).toBe(false);
    expect(signatureIsValid("{}", null, "secret")).toBe(false);
  });
  it("reads text messages for this number only", () => {
    const body = (id: string) => ({ entry: [{ changes: [{ value: { metadata: { phone_number_id: id }, contacts: [{ wa_id: "2547", profile: { name: "Brian" } }], messages: [{ id: "m1", from: "2547", type: "text", text: { body: "Hi" } }, { id: "m2", from: "2547", type: "image" }] } }] }] });
    expect(readWebhook(body("1"), "1")).toEqual([{ externalId: "m1", phone: "2547", name: "Brian", body: "Hi" }]);
    expect(readWebhook(body("2"), "1")).toEqual([]);
    expect(readWebhook({ hello: 1 }, "1")).toEqual([]);
  });
});

describe("accounts", () => {
  it("starts and ends sessions", async () => {
    const b = await openDemo(db, "sw");
    const token = await startSession(db, b.id);
    expect((await businessForToken(db, token))?.name).toBe("Duka la Amina");
    await endSession(db, token);
    expect(await businessForToken(db, token)).toBeNull();
  });
  it("pauses sign-in after repeated wrong passwords", async () => {
    const b = await testShop(db);
    const [{ login }] = (await db.query<{ login: string }>("select login from businesses where id = $1", [b.id])) as [{ login: string }];
    expect(await logIn(db, login, "a long password")).toMatchObject({ id: b.id });
    for (let i = 0; i < 8; i++) expect(await logIn(db, login, "wrong")).toBe("wrong");
    expect(await logIn(db, login, "a long password")).toBe("paused");
  });
});

describe("commands from Claude", () => {
  const heard = (h: object) => toCommand(Heard.parse({ intent: "unknown", items: [], product: null, unit: null, quantity: null, amount: null, note: null, period: null, customer: null, on_credit: null, ...h }));
  it("converts a sale", () =>
    expect(heard({ intent: "record_sale", items: [{ product: "Sugar", quantity: 2, line_total: 300 }] })).toEqual({
      intent: "record_sale", items: [{ product: "Sugar", quantity: 2, totalCents: 30000 }] }));
  it("treats an incomplete command as not understood", () => {
    expect(heard({ intent: "record_sale" })).toEqual({ intent: "unknown" });
    expect(heard({ intent: "set_price", product: "Sugar" })).toEqual({ intent: "unknown" });
  });
});
