import { interpret } from "./ai";
import type { Database, Queryable } from "./db";
import { matchProduct } from "./language/match";
import { readDecision, readQuantity } from "./language/parse";
import { listMessages, sendReply } from "./messages";
import { speaker, type Speaker } from "./say";
import * as shop from "./shop";
import { ShopError } from "./shop";
import type { AssistantReply, Business, Command, Product, ReplyKind, SpokenItem } from "./types";

/** A change with every product and amount settled, exactly as it was read back to the owner. */
type Plan =
  | { do: "sale"; lines: shop.Line[] }
  | { do: "stock"; lines: { productId: string; quantity: number }[] }
  | { do: "set_stock"; productId: string; quantity: number }
  | { do: "expense"; amountCents: number; note: string }
  | { do: "price"; productId: string; priceCents: number }
  | { do: "product"; name: string; unit: string; priceCents: number; stock: number }
  | { do: "undo"; transactionId: string }
  | { do: "send"; messageId: string; text: string; customer: string }
  /** Not a change yet: the assistant needs to know which product, or how many. */
  | { do: "ask"; need: "product" | "quantity"; index: number; options: string[]; command: Command };

interface OpenAction {
  id: string;
  command: Plan;
  question: AssistantReply;
}

const MAX_QUANTITY = 1_000_000;
const MAX_CENTS = 10_000_000_000;
const WAITS_FOR = "10 minutes";

const reply = (text: string, kind: ReplyKind = "answer"): AssistantReply => ({ text, kind, expectsAnswer: false });

export async function respond(
  db: Database,
  business: Business,
  input: { text: string; requestId?: string; actionId?: string },
): Promise<AssistantReply> {
  const say = speaker(business.settings.language, business.currency);
  const open = await findOpen(db, business.id, input.actionId);
  const decision = readDecision(input.text);

  if (decision) {
    if (open && open.command.do !== "ask") return settle(db, business, say, open, decision);
    if (open && decision === "no") {
      await close(db, open.id, "cancelled");
      return reply(say.cancelled());
    }
    if (!open) {
      // A repeated yes, or a button on an old question.
      return reply((await justSaved(db, business.id, input.actionId)) ? say.alreadySaved() : say.nothingWaiting());
    }
  }

  const products = await shop.listProducts(db, business.id);
  let command = open?.command.do === "ask" ? fillGap(open.command, input.text, products) : null;
  command ??= await interpret(db, business, input.text, products);

  const outcome = await prepare(db, business, say, command, products);
  if ("answer" in outcome) {
    // A question in the middle of a sale should not lose the sale.
    return open && open.command.do !== "ask"
      ? { ...outcome.answer, text: outcome.answer.text + say.stillWaiting(), kind: "question", confirmId: open.id, expectsAnswer: true }
      : outcome.answer;
  }

  const { plan, question, sure } = outcome;
  const direct = plan.do !== "ask" && plan.do !== "send" && plan.do !== "undo" && !business.settings.confirm && sure;
  const asked: AssistantReply = {
    text: (open && open.command.do !== "ask" ? say.dropped() : "") + question.text,
    kind: "question",
    options: question.options,
    expectsAnswer: true,
  };
  const action = await openAction(db, business.id, plan, asked, input.requestId);
  if (!action.fresh) {
    return action.status === "pending" ? withId(action.open) : reply(say.alreadySaved());
  }
  return direct ? settle(db, business, say, action.open, "yes") : withId(action.open);
}

const withId = (open: OpenAction): AssistantReply =>
  open.command.do === "ask" ? open.question : { ...open.question, confirmId: open.id };

async function findOpen(db: Queryable, businessId: string, id?: string): Promise<OpenAction | null> {
  const rows = await db.query<OpenAction>(
    `select id, command, question from actions
     where business_id = $1 and status = 'pending' and ($2::uuid is null or id = $2::uuid)
       and created_at > now() - interval '${WAITS_FOR}'
     order by created_at desc limit 1`,
    [businessId, id ?? null],
  );
  return rows[0] ?? null;
}

async function justSaved(db: Queryable, businessId: string, id?: string): Promise<boolean> {
  const rows = await db.query(
    `select id from actions where business_id = $1 and status = 'done' and command->>'do' <> 'ask'
       and case when $2::uuid is null then settled_at > now() - interval '1 minute' else id = $2::uuid end limit 1`,
    [businessId, id ?? null],
  );
  return rows.length > 0;
}

async function close(db: Queryable, id: string, status: "done" | "cancelled"): Promise<boolean> {
  const rows = await db.query(
    "update actions set status = $2, settled_at = now() where id = $1 and status = 'pending' returning id",
    [id, status],
  );
  return rows.length > 0;
}

/** Stores the question. Any earlier unanswered question is cancelled, so "yes" always has one meaning. */
async function openAction(db: Database, businessId: string, plan: Plan, question: AssistantReply, requestId?: string) {
  return db.transaction(async (tx) => {
    const rows = await tx.query<OpenAction>(
      `insert into actions (business_id, request_id, command, question) values ($1, $2, $3::jsonb, $4::jsonb)
       on conflict (business_id, request_id) do nothing returning id, command, question`,
      [businessId, requestId ?? null, JSON.stringify(plan), JSON.stringify(question)],
    );
    if (rows[0]) {
      await tx.query(
        "update actions set status = 'cancelled', settled_at = now() where business_id = $1 and status = 'pending' and id <> $2",
        [businessId, rows[0].id],
      );
      return { fresh: true, open: rows[0], status: "pending" };
    }
    const [old] = await tx.query<OpenAction & { status: string }>(
      "select id, command, question, status from actions where business_id = $1 and request_id = $2",
      [businessId, requestId],
    );
    return { fresh: false, open: old!, status: old!.status };
  });
}

/** Uses a short answer such as "brown sugar" or "three" to complete the earlier request. */
function fillGap(gap: Extract<Plan, { do: "ask" }>, text: string, products: Product[]): Command | null {
  const command = structuredClone(gap.command);
  if (gap.need === "quantity") {
    const quantity = readQuantity(text);
    if (quantity === null || !("items" in command) || text.trim().split(/\s+/).length > 5) return null;
    command.items[gap.index]!.quantity = quantity;
    return command;
  }
  if (text.trim().split(/\s+/).length > 5) return null;
  const match = matchProduct(text, products.filter((p) => gap.options.includes(p.id)));
  if (match.products.length !== 1) return null;
  const name = match.products[0]!.name;
  if ("items" in command) command.items[gap.index]!.product = name;
  else if ("product" in command) command.product = name;
  return command;
}

type Outcome =
  | { answer: AssistantReply }
  | { plan: Plan; question: { text: string; options?: string[] }; sure: boolean };

/** Answers a question straight away, or works out the exact change to ask about. */
async function prepare(
  db: Database,
  business: Business,
  say: Speaker,
  command: Command,
  products: Product[],
): Promise<Outcome> {
  const answer = (text: string, kind?: ReplyKind): Outcome => ({ answer: reply(text, kind) });

  const find = (spoken: string, index = 0): { product: Product; sure: boolean } | { stop: Outcome } => {
    const match = matchProduct(spoken, products);
    if (!match.products.length) return { stop: answer(say.noProduct(spoken), "problem") };
    if (match.products.length > 1) {
      const some = match.products.slice(0, 5);
      const options = some.map((p) => p.name);
      return {
        stop: {
          plan: { do: "ask", need: "product", index, options: some.map((p) => p.id), command },
          question: { text: say.askWhich(spoken, options), options },
          sure: true,
        },
      };
    }
    return { product: match.products[0]!, sure: match.sure };
  };

  const findAll = (items: SpokenItem[]) => {
    const lines: { product: Product; quantity: number; totalCents: number | null }[] = [];
    let sure = true;
    for (const [index, item] of items.entries()) {
      const found = find(item.product, index);
      if ("stop" in found) return found;
      sure &&= found.sure;
      if (item.quantity === null) {
        return {
          stop: {
            plan: { do: "ask", need: "quantity", index, options: [], command },
            question: { text: say.askQuantity(found.product) },
            sure: true,
          } satisfies Outcome,
        };
      }
      const quantity = Math.round(item.quantity * 1000) / 1000;
      if (!(quantity > 0 && quantity <= MAX_QUANTITY)) return { stop: answer(say.badNumber(), "problem") };
      const twin = lines.find((l) => l.product.id === found.product.id);
      const price = item.totalCents ?? Math.round(found.product.priceCents * quantity);
      if (twin) {
        twin.quantity += quantity;
        twin.totalCents! += price;
      } else lines.push({ product: found.product, quantity, totalCents: price });
    }
    return { lines: lines.map((l) => ({ ...l, totalCents: l.totalCents! })), sure };
  };
  const validAmount = (cents: number, min = 0) => Number.isFinite(cents) && cents >= min && cents <= MAX_CENTS;

  switch (command.intent) {
    case "record_sale": {
      const found = findAll(command.items);
      if ("stop" in found) return found.stop;
      const short = found.lines.find((l) => l.quantity > l.product.stock);
      if (short) return answer(say.notEnough(short.product), "problem");
      const total = found.lines.reduce((sum, l) => sum + l.totalCents, 0);
      if (!validAmount(total)) return answer(say.badNumber(), "problem");
      const lines = found.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity, totalCents: l.totalCents }));
      return { plan: { do: "sale", lines }, question: { text: say.askSale(found.lines, total) }, sure: found.sure };
    }
    case "add_stock": {
      const found = findAll(command.items);
      if ("stop" in found) return found.stop;
      const lines = found.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity }));
      return { plan: { do: "stock", lines }, question: { text: say.askStock(found.lines) }, sure: found.sure };
    }
    case "set_stock": {
      const found = find(command.product);
      if ("stop" in found) return found.stop;
      if (!(command.quantity >= 0 && command.quantity <= MAX_QUANTITY)) return answer(say.badNumber(), "problem");
      return {
        plan: { do: "set_stock", productId: found.product.id, quantity: command.quantity },
        question: { text: say.askSetStock(found.product, command.quantity) },
        sure: found.sure,
      };
    }
    case "record_expense": {
      if (!validAmount(command.amountCents, 1)) return answer(say.badNumber(), "problem");
      const note = command.note.slice(0, 200);
      return {
        plan: { do: "expense", amountCents: command.amountCents, note },
        question: { text: say.askExpense(command.amountCents, note) },
        sure: true,
      };
    }
    case "set_price": {
      const found = find(command.product);
      if ("stop" in found) return found.stop;
      if (!validAmount(command.priceCents)) return answer(say.badNumber(), "problem");
      return {
        plan: { do: "price", productId: found.product.id, priceCents: command.priceCents },
        question: { text: say.askPrice(found.product, command.priceCents) },
        sure: found.sure,
      };
    }
    case "add_product": {
      const name = command.name.slice(0, 80);
      if (products.some((p) => p.name.toLowerCase() === name.toLowerCase())) return answer(say.productExists(name), "problem");
      if (!validAmount(command.priceCents) || !(command.stock >= 0 && command.stock <= MAX_QUANTITY)) {
        return answer(say.badNumber(), "problem");
      }
      return {
        plan: { do: "product", name, unit: command.unit, priceCents: command.priceCents, stock: command.stock },
        question: { text: say.askProduct(name, command.unit, command.priceCents, command.stock) },
        sure: true,
      };
    }
    case "undo": {
      const [last] = await shop.listHistory(db, business.id, { limit: 1, onlyActive: true });
      if (!last) return answer(say.nothingToUndo());
      return { plan: { do: "undo", transactionId: last.id }, question: { text: say.askUndo(last) }, sure: true };
    }
    case "read_messages": {
      const waiting = await listMessages(db, business.id, "waiting");
      const first = waiting[0];
      if (!first) return answer(say.noMessages());
      return {
        plan: { do: "send", messageId: first.id, text: first.draft, customer: first.customerName },
        question: { text: say.askSend(first.customerName, first.body, first.draft, waiting.length) },
        sure: true,
      };
    }
    case "check_stock":
    case "check_price": {
      const found = find(command.product);
      if ("stop" in found) return found.stop;
      return answer(command.intent === "check_stock" ? say.stock(found.product) : say.price(found.product));
    }
    case "low_stock":
      return answer(say.low(products.filter((p) => p.stock <= p.lowStockAt)));
    case "sales_summary":
      return answer(say.sales(await shop.getReport(db, business, command.period)));
    case "best_sellers":
      return answer(say.best(await shop.getReport(db, business, command.period)));
    case "report":
      return answer(spokenReport(say, await shop.getReport(db, business, command.period)));
    case "help":
      return answer(say.help());
    case "past_date":
      return answer(say.pastDate(), "problem");
    case "unknown":
      return answer(say.unknown(), "problem");
  }
}

export function spokenReport(say: Speaker, report: shop.Report): string {
  return [say.sales(report), say.best(report), say.low(report.low), say.inventory(report)].filter(Boolean).join(" ");
}

/** Carries out the change after a yes, or drops it after a no. */
async function settle(
  db: Database,
  business: Business,
  say: Speaker,
  open: OpenAction,
  decision: "yes" | "no",
): Promise<AssistantReply> {
  const plan = open.command;
  if (plan.do === "ask") return reply(say.nothingWaiting());
  if (decision === "no") {
    await close(db, open.id, "cancelled");
    return reply(plan.do === "send" ? say.keptMessage() : say.cancelled());
  }
  if (plan.do === "send") {
    if (!(await close(db, open.id, "done"))) return reply(say.alreadySaved());
    const result = await sendReply(db, business.id, plan.messageId, plan.text);
    if (result === "sent") return reply(say.sent(plan.customer), "saved");
    return reply(result === "failed" ? say.sendFailed() : say.changed(), "problem");
  }
  try {
    return await db.transaction(async (tx) => {
      // Closing the action is part of the same transaction, so it is saved once or not at all.
      if (!(await close(tx, open.id, "done"))) return reply(say.alreadySaved());
      return reply(await carryOut(tx, business, say, plan, open.id), "saved");
    });
  } catch (error) {
    if (!(error instanceof ShopError)) throw error;
    await close(db, open.id, "cancelled");
    if (error.code === "not_enough_stock") {
      return reply(plan.do === "undo" ? say.cannotUndo(error.product!) : say.notEnough(error.product!), "problem");
    }
    return reply(error.code === "name_taken" && plan.do === "product" ? say.productExists(plan.name) : say.changed(), "problem");
  }
}

async function carryOut(
  tx: Queryable,
  business: Business,
  say: Speaker,
  plan: Exclude<Plan, { do: "ask" | "send" }>,
  actionId: string,
): Promise<string> {
  const id = business.id;
  const withProducts = async <L extends { productId: string }>(lines: L[]) => {
    const products = await shop.listProducts(tx, id);
    return lines.map((line) => ({ ...line, product: products.find((p) => p.id === line.productId)! }));
  };
  switch (plan.do) {
    case "sale": {
      await shop.recordSale(tx, id, plan.lines, actionId);
      const lines = await withProducts(plan.lines);
      const low = lines.map((l) => l.product).filter((p) => p.stock <= p.lowStockAt);
      return say.savedSale(lines, plan.lines.reduce((sum, l) => sum + l.totalCents, 0), low);
    }
    case "stock":
      await shop.recordRestock(tx, id, plan.lines, actionId);
      return say.savedStock(await withProducts(plan.lines));
    case "set_stock": {
      const [line] = await withProducts([plan]);
      if (!line?.product) throw new ShopError("not_found");
      await shop.setStock(tx, id, line.product, plan.quantity, actionId);
      return say.savedStock([{ product: { ...line.product, stock: plan.quantity }, quantity: plan.quantity }]);
    }
    case "expense":
      await shop.recordExpense(tx, id, plan.amountCents, plan.note, actionId);
      return say.savedExpense(plan.amountCents);
    case "price": {
      await shop.setPrice(tx, id, plan.productId, plan.priceCents);
      const [line] = await withProducts([plan]);
      return say.savedPrice(line!.product, plan.priceCents);
    }
    case "product":
      await shop.createProduct(tx, id, { ...plan, aliases: [], costCents: null, lowStockAt: 5 });
      return say.savedProduct(plan.name);
    case "undo":
      await shop.voidTransaction(tx, id, plan.transactionId);
      return say.savedUndo();
  }
}
