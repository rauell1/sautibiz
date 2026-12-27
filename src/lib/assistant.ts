import { interpret } from "./ai";
import type { Database, Queryable } from "./db";
import * as debts from "./debts";
import { matchCustomer, matchProduct } from "./language/match";
import { readDecision, readQuantity } from "./language/parse";
import { readSetupAnswer, readShortcut, type Goods, type SetupStep } from "./language/setup";
import { countWaiting, listMessages, sendReply } from "./messages";
import { speaker, type Speaker } from "./say";
import * as shop from "./shop";
import { ShopError } from "./shop";
import type { AssistantReply, Business, Command, Product, ReplyKind, SpokenItem } from "./types";

/** A change with every product and amount settled, exactly as it was read back to the owner. */
export type Plan =
  | { do: "sale"; lines: shop.Line[]; customer?: string }
  | { do: "debt"; customer: string; amountCents: number }
  | { do: "payment"; customerId: string; customer: string; amountCents: number }
  | { do: "stock"; lines: { productId: string; quantity: number }[] }
  | { do: "set_stock"; productId: string; quantity: number }
  | { do: "expense"; amountCents: number; note: string }
  | { do: "price"; productId: string; priceCents: number }
  /** `setup` holds the products still to ask about, while the owner is setting up the shop. */
  | { do: "product"; /** Chosen before it is saved, so it can be sold offline. */ id?: string; name: string; unit: string; priceCents: number; stock: number; setup?: Goods[] }
  | { do: "undo"; transactionId: string }
  | { do: "send"; messageId: string; text: string; customer: string }
  /** Not a change yet: the assistant needs to know which product or customer, or how many. */
  | { do: "ask"; need: "product" | "quantity" | "customer"; index: number; options: string[]; command: Command }
  | { do: "setup"; step: SetupStep; draft: Partial<Goods>; queue: Goods[]; added: boolean };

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
  input: { text: string; requestId?: string; actionId?: string; quick?: { do: "sale" | "stock"; productId: string } },
  /** On a phone without internet, where nothing is saved until the server has it. */
  onPhone = false,
): Promise<AssistantReply> {
  const say = speaker(business.settings.language, business.currency, onPhone);
  const open = await findOpen(db, business.id, input.actionId);
  const setup = (draft: Partial<Goods>, queue: Goods[], added: boolean, before = "") =>
    askNext(db, business, say, { draft, queue, added, before, requestId: input.requestId });

  if (open?.command.do === "setup" && !input.quick) {
    const { step, draft, queue, added } = open.command;
    const heard = readSetupAnswer(step, input.text);
    switch (heard.is) {
      case "goods": return setup(heard.goods[0]!, heard.goods.slice(1), added);
      case "price":
      case "stock": {
        const { is: _, ...details } = heard;
        return setup({ ...draft, ...details, unit: details.unit ?? draft.unit }, queue, added);
      }
      case "skip": return setup(queue[0] ?? {}, queue.slice(1), added, say.setupSkipped());
      case "unclear": return setup(draft, queue, added, say.setupUnclear());
      case "finished":
        await close(db, open.id, "cancelled");
        return reply(say.setupDone((await shop.listProducts(db, business.id)).length));
    }
  }
  const shortcut = input.quick ? null : readShortcut(input.text);
  if (shortcut === "setup") return setup({}, [], false, say.setupStart());

  const decision = input.quick ? null : readDecision(input.text);

  if (decision) {
    if (open && waitsForYes(open.command)) return settle(db, business, say, open, decision);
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
  let command: Command | null = shortcut === "today" ? { intent: "today" } : null;
  if (input.quick) {
    const product = products.find((p) => p.id === input.quick!.productId);
    if (!product) return reply(say.changed(), "problem");
    const items = [{ product: product.name, quantity: null, totalCents: null }];
    command = { intent: input.quick.do === "sale" ? "record_sale" : "add_stock", items };
  } else if (open?.command.do === "ask") command ??= fillGap(open.command, input.text, products, open.command.need === "customer" ? await debts.listCustomers(db, business.id) : []);
  command ??= await interpret(db, business, input.text, products);
  // In an empty shop, almost everything else has to wait until there is something to sell.
  if (!products.length && NEEDS_PRODUCTS.has(command.intent)) return setup({}, [], false, say.setupStart());

  const outcome = await prepare(db, business, say, command, products);
  if ("answer" in outcome) {
    // A question in the middle of a sale should not lose the sale.
    return open && waitsForYes(open.command)
      ? { ...outcome.answer, text: outcome.answer.text + say.stillWaiting(), kind: "question", confirmId: open.id, expectsAnswer: true }
      : outcome.answer;
  }

  const { plan, question, sure } = outcome;
  const direct = waitsForYes(plan) && plan.do !== "send" && plan.do !== "undo" && !business.settings.confirm && sure;
  const dropped = open && waitsForYes(open.command) ? say.dropped() : "";
  const asked: AssistantReply = {
    text: dropped + question.text,
    aloud: question.aloud && dropped + question.aloud,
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

/** Some open actions wait for a missing detail. The others wait for a yes or a no. */
const waitsForYes = (plan: Plan) => plan.do !== "ask" && plan.do !== "setup";

const withId = (open: OpenAction): AssistantReply =>
  !waitsForYes(open.command) ? open.question : { ...open.question, confirmId: open.id };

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
    `select id from actions where business_id = $1 and status = 'done' and command->>'do' not in ('ask', 'setup')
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

/** Asks for the next missing detail of a product. Once it has them all, it reads the product back like any other change. */
async function askNext(
  db: Database,
  business: Business,
  say: Speaker,
  { draft, queue, added, before = "", requestId }: { draft: Partial<Goods>; queue: Goods[]; added: boolean; before?: string; requestId?: string },
): Promise<AssistantReply> {
  const names = new Set((await shop.listProducts(db, business.id)).map((p) => p.name.toLowerCase()));
  let text = before;
  while (draft.name && names.has(draft.name.toLowerCase())) {
    text += say.setupHas(draft.name);
    [draft = {}, ...queue] = queue;
  }
  const { name, unit = "piece", priceCents, stock } = draft;
  const ready = name !== undefined && priceCents !== undefined && stock !== undefined;
  if (ready && !(priceCents > 0 && priceCents <= MAX_CENTS && stock >= 0 && stock <= MAX_QUANTITY)) {
    return askNext(db, business, say, { draft: { name, unit: draft.unit }, queue, added, before: say.badNumber() + " ", requestId });
  }
  const step: SetupStep = name === undefined ? "name" : priceCents === undefined ? "price" : "stock";
  const plan: Plan = ready
    ? { do: "product", id: crypto.randomUUID(), name, unit, priceCents, stock: Math.round(stock * 1000) / 1000, setup: queue }
    : { do: "setup", step, draft, queue, added };
  text += ready ? say.askProduct(name, unit, priceCents, stock) : say.askSetup(step, draft, !added);
  const options = ready ? undefined : [step === "name" ? say.finished() : say.skip()];
  const action = await openAction(db, business.id, plan, { text, kind: "question", options, expectsAnswer: true }, requestId);
  if (action.status !== "pending") return reply(say.alreadySaved());
  return ready && action.fresh && !business.settings.confirm ? settle(db, business, say, action.open, "yes") : withId(action.open);
}

const NEEDS_PRODUCTS = new Set<Command["intent"]>([
  "record_sale", "add_stock", "set_stock", "set_price", "check_stock", "check_price", "low_stock", "unknown",
]);

/** Uses a short answer such as "brown sugar" or "three" to complete the earlier request. */
function fillGap(gap: Extract<Plan, { do: "ask" }>, text: string, products: Product[], customers: debts.Customer[]): Command | null {
  const command = structuredClone(gap.command);
  if (gap.need === "quantity") {
    const quantity = readQuantity(text);
    if (quantity === null || !("items" in command) || text.trim().split(/\s+/).length > 5) return null;
    command.items[gap.index]!.quantity = quantity;
    return command;
  }
  if (text.trim().split(/\s+/).length > 5) return null;
  if (gap.need === "customer") {
    const [customer, ...others] = matchCustomer(text, customers.filter((c) => gap.options.includes(c.id)));
    if (!customer || others.length || !("customer" in command)) return null;
    command.customer = customer.name;
    return command;
  }
  const match = matchProduct(text, products.filter((p) => gap.options.includes(p.id)));
  if (match.products.length !== 1) return null;
  const name = match.products[0]!.name;
  if ("items" in command) command.items[gap.index]!.product = name;
  else if ("product" in command) command.product = name;
  return command;
}

type Outcome =
  | { answer: AssistantReply }
  | { plan: Plan; question: { text: string; aloud?: string; options?: string[] }; sure: boolean };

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
            question: {
              text: say.askQuantity(found.product),
              options: command.intent === "record_sale"
                ? ["1", "2", "3", "5"].filter((n) => Number(n) <= found.product.stock)
                : ["5", "10", "20", "50"],
            },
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
  /** The customer a name means, or null for a name that is not in the book. */
  const findCustomer = async (spoken: string): Promise<{ customer: debts.Customer | null } | { stop: Outcome }> => {
    const found = matchCustomer(spoken, await debts.listCustomers(db, business.id));
    if (found.length < 2) return { customer: found[0] ?? null };
    const some = found.slice(0, 5);
    const options = some.map((c) => c.name);
    return {
      stop: {
        plan: { do: "ask", need: "customer", index: 0, options: some.map((c) => c.id), command },
        question: { text: say.askWhichCustomer(spoken, options), options },
        sure: true,
      },
    };
  };
  const sameName = (spoken: string, customer: debts.Customer | null) => customer?.name.toLowerCase() === spoken.toLowerCase();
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
      if (command.customer) {
        const who = await findCustomer(command.customer);
        if ("stop" in who) return who.stop;
        const customer = who.customer?.name ?? command.customer;
        return {
          plan: { do: "sale", lines, customer },
          question: { text: say.askCredit(found.lines, total, customer, who.customer?.owedCents ?? null) },
          sure: found.sure && sameName(command.customer, who.customer),
        };
      }
      return { plan: { do: "sale", lines }, question: { text: say.askSale(found.lines, total), aloud: say.askSaleAloud(found.lines, total) }, sure: found.sure };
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
    case "record_debt": {
      if (!validAmount(command.amountCents, 1)) return answer(say.badNumber(), "problem");
      const who = await findCustomer(command.customer);
      if ("stop" in who) return who.stop;
      const customer = who.customer?.name ?? command.customer;
      return {
        plan: { do: "debt", customer, amountCents: command.amountCents },
        question: { text: say.askDebt(customer, command.amountCents, who.customer?.owedCents ?? null) },
        sure: sameName(command.customer, who.customer),
      };
    }
    case "record_payment": {
      const who = await findCustomer(command.customer);
      if ("stop" in who) return who.stop;
      const { customer } = who;
      if (!customer) return answer(say.noCustomer(command.customer), "problem");
      if (!customer.owedCents) return answer(say.debt(customer));
      const amountCents = command.amountCents ?? customer.owedCents;
      if (!validAmount(amountCents, 1)) return answer(say.badNumber(), "problem");
      if (amountCents > customer.owedCents) return answer(say.paidTooMuch(customer.name, customer.owedCents), "problem");
      return {
        plan: { do: "payment", customerId: customer.id, customer: customer.name, amountCents },
        question: { text: say.askPayment(customer.name, amountCents, customer.owedCents - amountCents) },
        sure: command.amountCents !== null && sameName(command.customer, customer),
      };
    }
    case "check_debt": {
      const who = await findCustomer(command.customer);
      if ("stop" in who) return who.stop;
      return answer(who.customer ? say.debt(who.customer) : say.noCustomer(command.customer));
    }
    case "list_debts":
      return answer(say.debts(await debts.listCustomers(db, business.id)));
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
        plan: { do: "product", id: crypto.randomUUID(), name, unit: command.unit, priceCents: command.priceCents, stock: command.stock },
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
    case "today":
      return answer(say.today(await shop.getReport(db, business, "today"), await countWaiting(db, business.id)));
    case "best_sellers":
      return answer(say.best(await shop.getReport(db, business, command.period)));
    case "report":
      return answer(spokenReport(say, await shop.getReport(db, business, command.period), debts.totalOwed(await debts.listCustomers(db, business.id))));
    case "help":
      return answer(say.help());
    case "past_date":
      return answer(say.pastDate(), "problem");
    case "unknown":
      return answer(say.unknown(), "problem");
  }
}

export function spokenReport(say: Speaker, report: shop.Report, owedCents: number): string {
  return [say.sales(report), say.owed(owedCents), say.best(report), say.low(report.low), say.inventory(report)].filter(Boolean).join(" ");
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
  if (plan.do === "ask" || plan.do === "setup") return reply(say.nothingWaiting());
  const nextProduct = async (before: string, kind: ReplyKind): Promise<AssistantReply> => {
    const [draft = {}, ...queue] = (plan.do === "product" && plan.setup) || [];
    return { ...(await askNext(db, business, say, { draft, queue, added: true, before })), kind };
  };
  if (decision === "no") {
    await close(db, open.id, "cancelled");
    if (plan.do === "product" && plan.setup) return nextProduct(say.setupNotSaved(), "question");
    return reply(plan.do === "send" ? say.keptMessage() : say.cancelled());
  }
  if (plan.do === "send") {
    if (!(await close(db, open.id, "done"))) return reply(say.alreadySaved());
    const result = await sendReply(db, business.id, plan.messageId, plan.text);
    if (result === "sent") return reply(say.sent(plan.customer), "saved");
    return reply(result === "failed" ? say.sendFailed() : say.changed(), "problem");
  }
  try {
    const saved = await db.transaction(async (tx) => {
      // Closing the action is part of the same transaction, so it is saved once or not at all.
      if (!(await close(tx, open.id, "done"))) return reply(say.alreadySaved());
      return reply(await carryOut(tx, business, say, plan, { id: open.id }), "saved");
    });
    return saved.kind === "saved" && plan.do === "product" && plan.setup ? nextProduct(saved.text + " ", "saved") : saved;
  } catch (error) {
    if (!(error instanceof ShopError)) throw error;
    await close(db, open.id, "cancelled");
    if (error.code === "not_enough_stock") {
      return reply(plan.do === "undo" ? say.cannotUndo(error.product!) : say.notEnough(error.product!), "problem");
    }
    if (error.code === "already_paid") return reply(say.alreadyPaid(), "problem");
    return reply(error.code === "name_taken" && plan.do === "product" ? say.productExists(plan.name) : say.changed(), "problem");
  }
}

async function carryOut(
  tx: Queryable,
  business: Business,
  say: Speaker,
  plan: Exclude<Plan, { do: "ask" | "setup" | "send" }>,
  mark: shop.Mark,
): Promise<string> {
  const id = business.id;
  const withProducts = async <L extends { productId: string }>(lines: L[]) => {
    const products = await shop.listProducts(tx, id);
    return lines.map((line) => ({ ...line, product: products.find((p) => p.id === line.productId)! }));
  };
  switch (plan.do) {
    case "sale": {
      const customerId = plan.customer ? await debts.customerNamed(tx, id, plan.customer) : undefined;
      await shop.recordSale(tx, id, plan.lines, mark, customerId);
      const lines = await withProducts(plan.lines);
      const low = lines.map((l) => l.product).filter((p) => p.stock <= p.lowStockAt);
      if (customerId) return say.savedCredit(lines, plan.customer!, await debts.lockOwed(tx, id, customerId), low);
      return say.savedSale(lines, plan.lines.reduce((sum, l) => sum + l.totalCents, 0), low);
    }
    case "debt": {
      const customerId = await debts.customerNamed(tx, id, plan.customer);
      await debts.recordDebt(tx, id, customerId, plan.amountCents, "", mark);
      return say.savedDebt(plan.customer, await debts.lockOwed(tx, id, customerId));
    }
    case "payment":
      await debts.recordPayment(tx, id, plan.customerId, plan.amountCents, mark);
      return say.savedPayment(plan.customer, await debts.lockOwed(tx, id, plan.customerId));
    case "stock":
      await shop.recordRestock(tx, id, plan.lines, mark);
      return say.savedStock(await withProducts(plan.lines));
    case "set_stock": {
      const [line] = await withProducts([plan]);
      if (!line?.product) throw new ShopError("not_found");
      await shop.setStock(tx, id, line.product, plan.quantity, mark);
      return say.savedStock([{ product: { ...line.product, stock: plan.quantity }, quantity: plan.quantity }]);
    }
    case "expense":
      await shop.recordExpense(tx, id, plan.amountCents, plan.note, mark);
      return say.savedExpense(plan.amountCents);
    case "price": {
      await shop.setPrice(tx, id, plan.productId, plan.priceCents);
      const [line] = await withProducts([plan]);
      return say.savedPrice(line!.product, plan.priceCents);
    }
    case "product":
      await shop.createProduct(tx, id, { ...plan, aliases: [], costCents: null, lowStockAt: 5 }, plan.id);
      return say.savedProduct(plan.name);
    case "undo":
      await shop.voidTransaction(tx, id, plan.transactionId);
      return say.savedUndo();
  }
}
