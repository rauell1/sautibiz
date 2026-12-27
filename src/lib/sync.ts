import { z } from "zod";
import type { Plan } from "./assistant";
import type { Database, Queryable } from "./db";
import * as debts from "./debts";
import { UNITS } from "./language/units";
import { speaker, type Speaker } from "./say";
import * as shop from "./shop";
import { ShopError } from "./shop";
import type { Business, Product } from "./types";

/*
 * Brings in what an owner recorded while the phone had no internet. Those
 * things have already happened, so a sale is saved even when the stock no
 * longer allows it, and the owner is told what to check.
 *
 * A phone can be offline across several releases. Commands may be added here,
 * but the ones below must stay understood.
 */

const id = z.uuid();
const cents = z.int().min(0).max(10_000_000_000);
const quantity = z.number().min(0).max(1_000_000);
const name = z.string().trim().min(1).max(80);
const lines = <T extends z.ZodRawShape>(shape: T) => z.array(z.object({ productId: id, quantity: quantity.positive(), ...shape })).min(1).max(100);

const Command = z.discriminatedUnion("do", [
  z.object({ do: z.literal("sale"), lines: lines({ totalCents: cents }), customer: name.optional() }),
  z.object({ do: z.literal("debt"), customer: name, amountCents: cents }),
  z.object({ do: z.literal("payment"), customerId: id, customer: name, amountCents: cents }),
  z.object({ do: z.literal("stock"), lines: lines({}) }),
  z.object({ do: z.literal("set_stock"), productId: id, quantity }),
  z.object({ do: z.literal("expense"), amountCents: cents, note: z.string().max(200) }),
  z.object({ do: z.literal("price"), productId: id, priceCents: cents }),
  z.object({ do: z.literal("product"), id, name, unit: z.string().refine((u) => u in UNITS), priceCents: cents, stock: quantity }),
  z.object({ do: z.literal("undo"), transactionId: id }),
  /** A "yes" that was sent just as the connection dropped, so nobody knows whether it arrived. */
  z.object({ do: z.literal("answer"), actionId: id }),
]);

export const Change = z.object({
  id,
  at: z.iso.datetime(),
  /** The sentence it came from, in case that also reached the server. */
  requestId: id.optional(),
  command: Command,
});
export type Change = z.infer<typeof Change>;

export const SyncBody = z.object({
  /** Whose changes these are. */
  shop: id,
  /** The time on the phone when it was sent. The difference from our own time shows how wrong its clock is. */
  sentAt: z.iso.datetime(),
  changes: z.array(Change).max(100),
});

export interface SyncResult { id: string; status: "saved" | "already" | "failed"; /** Something the owner should know. */ notice?: string }

export async function syncChanges(
  db: Database, business: Business, { sentAt, changes }: Omit<z.infer<typeof SyncBody>, "shop">,
): Promise<{ results: SyncResult[] }> {
  const say = speaker(business.settings.language, business.currency);
  const wrongBy = Date.now() - Date.parse(sentAt);
  const results: SyncResult[] = [];
  for (const change of changes) {
    const at = new Date(Math.min(Date.now(), Date.parse(change.at) + wrongBy)).toISOString();
    try {
      results.push({ id: change.id, ...(await db.transaction((tx) => apply(tx, business, say, change, at))) });
    } catch (error) {
      // Anything else, such as a lost database, stops here and the phone sends the rest again later.
      if (!(error instanceof ShopError)) throw error;
      const notice = error.code === "not_found" ? say.syncGone() : error.code === "already_paid" ? say.alreadyPaid() : say.syncFailed();
      results.push({ id: change.id, status: "failed", notice });
    }
  }
  return { results };
}

type Outcome = Omit<SyncResult, "id">;
const outcome = (status: SyncResult["status"], notice?: string | null): Outcome => (notice ? { status, notice } : { status });

async function apply(tx: Queryable, business: Business, say: Speaker, change: Change, at: string): Promise<Outcome> {
  const { command } = change;
  if (command.do === "answer") return answer(tx, business, say, command.actionId, at);

  if (change.requestId) {
    const [heard] = await tx.query(
      "select id, status from actions where business_id = $1 and request_id = $2 and id <> $3 for update",
      [business.id, change.requestId, change.id],
    );
    if (heard?.status === "done") return outcome("already");
    // The server only got as far as asking. The owner answered on the phone instead.
    if (heard) await tx.query("update actions set status = 'cancelled', settled_at = now(), request_id = null where id = $1", [heard.id]);
  }
  const [fresh] = await tx.query(
    `insert into actions (id, business_id, request_id, command, question, status, settled_at)
     values ($1, $2, $3, $4::jsonb, '{}', 'done', now()) on conflict do nothing returning id`,
    [change.id, business.id, change.requestId ?? null, JSON.stringify(command)],
  );
  if (!fresh) {
    const [old] = await tx.query("select question->>'notice' as notice from actions where id = $1 and business_id = $2", [change.id, business.id]);
    if (!old) throw new ShopError("already_settled");
    return outcome("already", old.notice as string | null);
  }
  const notice = await carryOut(tx, business, say, command, { id: change.id, at });
  if (notice) await tx.query("update actions set question = $2::jsonb where id = $1", [change.id, JSON.stringify({ notice })]);
  return outcome("saved", notice);
}

/** Carries out a question that was waiting on the server, unless the yes did arrive. */
async function answer(tx: Queryable, business: Business, say: Speaker, actionId: string, at: string): Promise<Outcome> {
  const [open] = await tx.query("select command, status from actions where business_id = $1 and id = $2 for update", [business.id, actionId]);
  if (!open) throw new ShopError("not_found");
  if (open.status === "done") return outcome("already");
  const command = Command.safeParse(open.command);
  if (!command.success || command.data.do === "answer") throw new ShopError("already_settled");
  await tx.query("update actions set status = 'done', settled_at = now() where id = $1", [actionId]);
  return outcome("saved", await carryOut(tx, business, say, command.data, { id: actionId, at }));
}

type Settled = Exclude<z.infer<typeof Command>, { do: "answer" }>;
// Fails to compile when the assistant makes a change that this file cannot bring in.
const _covers = (plan: Exclude<Plan, { do: "ask" | "setup" | "send" | "product" }>): Settled => plan;

/** Returns what the owner should check, if anything. */
async function carryOut(tx: Queryable, business: Business, say: Speaker, c: Settled, mark: Required<shop.Mark>): Promise<string> {
  const short: Product[] = [];
  const warn = () => (short.length ? say.syncShort(short.map((p) => p.name)) : "");
  switch (c.do) {
    case "sale":
      await shop.recordSale(tx, business.id, c.lines, mark, c.customer && (await debts.customerNamed(tx, business.id, c.customer)), short);
      return warn();
    case "debt":
      await debts.recordDebt(tx, business.id, await debts.customerNamed(tx, business.id, c.customer), c.amountCents, "", mark);
      return "";
    case "payment": {
      // By name when the phone made up its own id for a customer it met offline.
      const [customer] = await tx.query(
        "select id, name from customers where business_id = $1 and (id = $2 or lower(name) = lower($3)) order by id = $2 desc limit 1",
        [business.id, c.customerId, c.customer],
      );
      if (!customer) throw new ShopError("not_found");
      const owed = await debts.lockOwed(tx, business.id, customer.id as string);
      const paid = Math.min(c.amountCents, owed);
      if (paid > 0) await debts.recordPayment(tx, business.id, customer.id as string, paid, mark);
      return paid < c.amountCents ? say.syncOverpaid(customer.name as string, c.amountCents, owed) : "";
    }
    case "stock":
      await shop.recordRestock(tx, business.id, c.lines, mark);
      return "";
    case "set_stock": {
      const [product] = (await shop.listProducts(tx, business.id)).filter((p) => p.id === c.productId);
      if (!product) throw new ShopError("not_found");
      await shop.setStock(tx, business.id, product, c.quantity, mark);
      return "";
    }
    case "expense":
      await shop.recordExpense(tx, business.id, c.amountCents, c.note, mark);
      return "";
    case "price":
      await shop.setPrice(tx, business.id, c.productId, c.priceCents);
      return "";
    case "product": {
      const taken = new Set((await shop.listProducts(tx, business.id)).map((p) => p.name.toLowerCase()));
      let saved = c.name;
      for (let n = 2; taken.has(saved.toLowerCase()); n += 1) saved = `${c.name.slice(0, 74)} (${n})`;
      await shop.createProduct(tx, business.id, { ...c, name: saved, aliases: [], costCents: null, lowStockAt: 5 }, c.id);
      return saved === c.name ? "" : say.syncRenamed(c.name, saved);
    }
    case "undo": {
      const [entry] = await tx.query("select voided_at from transactions where business_id = $1 and id = $2", [business.id, c.transactionId]);
      if (!entry) throw new ShopError("not_found");
      if (!entry.voided_at) await shop.voidTransaction(tx, business.id, c.transactionId, short);
      return warn();
    }
  }
}
