import type { Command, Period, SpokenItem } from "../types";
import { tokenize, type Token } from "./numbers";
import { unitFromWord } from "./units";

/*
 * The built-in interpreter. It needs no network and no API key, and it is what
 * the app falls back to when no AI is configured or cannot be reached.
 */

export const MONEY = new Set(["shillings", "shilling", "bob", "ksh", "kes", "sh", "kshs", "shs", "shilingi", "sarafu"]);
export const JOINERS = new Set(["and", "na", "plus", "pamoja", "pia", ","]);
export const FILLER = new Set([
  "i", "have", "has", "we", "just", "today", "leo", "please", "tafadhali", "now", "sasa", "the", "of", "a", "an", "za",
  "ya", "la", "wa", "cha", "vya", "to", "stock", "my", "some", "more", "new", "mpya", "ni", "it", "that", "me",
  "zangu", "yangu", "wangu", "in", "were", "was", "is", "are", "left", "remaining", "there", "still", "do",
  "zimebaki", "imebaki", "yamebaki", "kimebaki", "vimebaki", "umebaki", "zilizobaki", "iliyobaki", "nina", "ngapi",
  "kiasi", "gani", "stoo", "stoki", "hisa", "duka", "dukani", "kwenye", "katika", "how", "many", "much", "got",
]);

/** "I want to buy something" names no product. */
const VAGUE = /^(something|anything|things?|stuff|kitu|vitu)$/;

const has = (text: string, pattern: RegExp) => pattern.test(text);

function periodIn(text: string): Period {
  if (has(text, /\b(yesterday|jana)\b/)) return "yesterday";
  if (has(text, /\b(week|wiki|weekly)\b/)) return "week";
  if (has(text, /\b(month|mwezi|monthly)\b/)) return "month";
  return "today";
}

const cents = (amount: number) => Math.round(amount * 100);
const phrase = (tokens: Token[]) =>
  tokens
    .filter((t) => !FILLER.has(t.text) && !unitFromWord(t.text) && !JOINERS.has(t.text))
    .map((t) => t.text)
    .join(" ");

/** Takes "for 300 shillings" or "at 150 each" out of an item and returns the rest. */
function takeMoney(tokens: Token[]): { rest: Token[]; amount: number | null; each: boolean } {
  const each = tokens.some((t) => t.text === "each");
  const rest = tokens.filter((t) => t.text !== "each");
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i]!;
    if (token.value === undefined) continue;
    const before = rest[i - 1]?.text ?? "";
    const beforeThat = rest[i - 2]?.text ?? "";
    const after = rest[i + 1]?.text ?? "";
    const named = MONEY.has(before) || MONEY.has(after);
    const lead = MONEY.has(before) ? beforeThat : before;
    const linked = ["for", "at", "kwa", "@"].includes(lead);
    if (!named && !linked) continue;
    const start = i - (MONEY.has(before) ? 1 : 0) - (linked ? 1 : 0);
    const end = i + 1 + (MONEY.has(after) ? 1 : 0);
    return { rest: [...rest.slice(0, start), ...rest.slice(end)], amount: token.value, each: each || lead === "at" };
  }
  return { rest, amount: null, each };
}

function readItem(tokens: Token[]): SpokenItem | null {
  const money = takeMoney(tokens);
  let body = money.rest;
  // "to Mary" or "kwa Mary" names the customer, not the product.
  const customer = body.findIndex((t, i) => i > 0 && (t.text === "to" || t.text === "kwa"));
  if (customer > 0) body = body.slice(0, customer);
  const at = body.findIndex((t) => t.value !== undefined);
  let quantity = at >= 0 ? body[at]!.value! : null;
  if (quantity === null && body.some((t) => t.text === "a" || t.text === "an")) quantity = 1;
  const product = phrase(at >= 0 ? body.filter((_, i) => i !== at) : body);
  if (!product || VAGUE.test(product)) return null;
  const totalCents =
    money.amount === null ? null : cents(money.each && quantity ? money.amount * quantity : money.amount);
  return { product, quantity, totalCents };
}

export function readItems(tokens: Token[]): SpokenItem[] {
  const groups: Token[][] = [[]];
  for (const token of tokens) {
    if (JOINERS.has(token.text)) groups.push([]);
    else groups[groups.length - 1]!.push(token);
  }
  return groups.map(readItem).filter((item): item is SpokenItem => item !== null);
}

/** Everything after the first word that matches. */
function after(tokens: Token[], pattern: RegExp): Token[] {
  const at = tokens.findIndex((t) => pattern.test(t.text));
  return at < 0 ? tokens : tokens.slice(at + 1);
}

const YES = /^(yes|yeah|yep|yes please|correct|confirm|save|save it|send|send it|ok|okay|sure|that is right|thats right|right|go ahead|do it|ndio|ndiyo|naam|sawa|sawa sawa|hifadhi|tuma|thibitisha|kweli)$/;
const NO = /^(no|nope|no thanks|cancel|cancel it|cancel that|stop|wrong|dont|do not|dont save|do not save|not now|hapana|la|ghairi|acha|sitisha|si sahihi|usihifadhi|usitume|si sasa)$/;

/** Reads a clear yes or no. Anything longer is treated as a new instruction. */
export function readDecision(text: string): "yes" | "no" | null {
  const said = tokenize(text)
    .map((t) => t.text)
    .filter((w) => w !== ",")
    .join(" ")
    .replace(/^(yes|ndio|ndiyo) (yes|ndio|ndiyo|sawa|save it|send it|please)$/, "$1")
    .replace(/^(no|hapana) (no|hapana|cancel|cancel it|ghairi|thanks)$/, "$1");
  return YES.test(said) ? "yes" : NO.test(said) ? "no" : null;
}

export function readQuantity(text: string): number | null {
  const numbers = tokenize(text).filter((t) => t.value !== undefined);
  return numbers.length === 1 ? numbers[0]!.value! : null;
}

export function parseCommand(input: string): Command {
  const tokens = tokenize(input.replace(/\bkila (moja|mmoja|kimoja)\b/gi, "each"));
  const text = tokens.map((t) => (t.value !== undefined ? "#" : t.text)).join(" ");
  const numbers = tokens.filter((t) => t.value !== undefined).map((t) => t.value!);
  const asks = has(text, /\b(how|what|which|did|ngapi|gani|nini|je)\b/);
  const unknown: Command = { intent: "unknown" };
  if (!tokens.length) return unknown;

  if (has(text, /^(help|help me|msaada|nisaidie|what can (you|i)\b.*|unaweza (kufanya )?nini)$/)) return { intent: "help" };
  if (has(text, /\b(undo|tengua|reverse (it|that|the last))\b|\b(cancel|delete|remove) (the |my )?last\b|\bfuta .*mwisho\b/)) {
    return { intent: "undo" };
  }
  if (has(text, /\b(messages?|ujumbe|jumbe|inbox)\b/)) return { intent: "read_messages" };
  if (has(text, /\b(report|ripoti|summary|muhtasari)\b/)) return { intent: "report", period: periodIn(text) };
  if (has(text, /\bbest ?sell(ing|er|ers)?\b|\btop sell|\bsell(s|ing)? (the )?(most|best)\b|\bsold (the )?most\b|\bmost popular\b|\b(inauzwa|zinauzwa|zinazouzwa|inayouzwa|yanayouzwa) (sana|zaidi)\b/)) {
    return { intent: "best_sellers", period: periodIn(text) };
  }
  if (has(text, /\b(running (low|out)|low (on )?stock|low on|(need|needs) (to )?(re ?stock|restocking|buy)|restock(ing)?\?*$|should i (re ?stock|buy)|zinaisha|inaisha|inakaribia kuisha|zinakaribia kuisha|zimepungua|imepungua|zilizopungua|bidhaa gani .*(kuisha|kununua))\b/) && !numbers.length) {
    return { intent: "low_stock" };
  }

  // "I did not sell" must never become a sale.
  if (has(text, /\b(not|didnt|havent|never|dont|sijauza|sikuuza|sijaongeza|sijatumia|usi\w+)\b/)) return unknown;

  const past = has(text, /\b(yesterday|jana|juzi|last (week|month))\b/);

  // Prices
  const setPrice = has(text, /\b(set|change|update|make|increase|reduce|badilisha|weka|badili|ongeza|punguza)\b.*\b(price|bei)\b/);
  if (setPrice && numbers.length && !has(text, /\b(product|bidhaa)\b/)) {
    const at = tokens.map((t) => t.value !== undefined).lastIndexOf(true);
    const name = phrase(
      tokens.slice(0, at).filter((t) => !/^(set|change|update|make|increase|reduce|badilisha|weka|badili|ongeza|punguza|price|bei|to|be|iwe|kuwa|hadi|at)$/.test(t.text) && !MONEY.has(t.text)),
    );
    return name ? { intent: "set_price", product: name, priceCents: cents(tokens[at]!.value!) } : unknown;
  }
  if (!numbers.length && has(text, /\b(price|bei|how much (is|are|does)|cost)\b/) && !has(text, /\b(sales|mauzo|profit)\b/)) {
    const name = phrase(
      tokens.filter((t) => !/^(price|prices|bei|what|whats|how|much|is|are|does|cost|costs|shilingi|je|for|tell|niambie|nini|each)$/.test(t.text)),
    );
    if (name) return { intent: "check_price", product: name };
  }

  // Sales questions come before stock questions, because "nimeuza ngapi" uses the same question word.
  if (
    asks && has(text, /\b(sold|sell|sales|made|make|earned|earn|profit|expenses|spent|spend|revenue|nimeuza|mauzo|faida|nimepata|nimetumia|matumizi|mapato)\b/) ||
    has(text, /\b(total|todays?|my|show|tell me|check|jumla ya|onyesha|niambie) .*\b(sales|profit|expenses|revenue|mauzo|faida|matumizi)\b/) ||
    has(text, /^(sales|profit|expenses|mauzo|faida|matumizi)( (today|yesterday|this week|this month|leo|jana|ya leo|ya jana|ya wiki( hii)?|ya mwezi( huu)?))?$/)
  ) {
    return { intent: "sales_summary", period: periodIn(text) };
  }

  // Adding a product
  if (has(text, /\b(add|create|new|ongeza|sajili|weka)\b.*\b(product|bidhaa)\b/)) {
    const body = after(tokens, /^(product|bidhaa)$/).filter((t) => !/^(called|named|inayoitwa|iitwayo|mpya)$/.test(t.text));
    const money = takeMoney(body.map((t) => (/^(price|priced|bei|costing)$/.test(t.text) ? { text: "at" } : t)));
    const firstNumber = body.findIndex((t) => t.value !== undefined || /^(at|for|kwa|price|priced|bei|costing)$/.test(t.text) || MONEY.has(t.text));
    const name = phrase((firstNumber < 0 ? body : body.slice(0, firstNumber)).filter((t) => !JOINERS.has(t.text)));
    const others = money.rest.filter((t) => t.value !== undefined).map((t) => t.value!);
    if (!name || money.amount === null) return unknown;
    const unit = body.map((t) => unitFromWord(t.text)).find(Boolean) ?? "piece";
    return { intent: "add_product", name: name[0]!.toUpperCase() + name.slice(1), unit, priceCents: cents(money.amount), stock: others[0] ?? 0 };
  }

  if (has(text, /\b(spent|paid|pay|expense|nimetumia|nimelipa|gharama|matumizi)\b/)) {
    if (numbers.length !== 1) return unknown;
    if (past) return { intent: "past_date" };
    const note = tokens
      .filter((t) => t.value === undefined && !MONEY.has(t.text) && !/^(i|have|has|we|just|spent|paid|pay|expense|record|an|a|of|on|for|nimetumia|nimelipa|gharama|matumizi|ya|kwa|rekodi|today|leo|please|the|kulipa|,)$/.test(t.text))
      .map((t) => t.text)
      .join(" ");
    return { intent: "record_expense", amountCents: cents(numbers[0]!), note };
  }

  // "set sugar stock to 20"
  if (numbers.length === 1 && has(text, /\b(set|correct|change|weka|rekebisha)\b.*\b(to|iwe|kuwa|ziwe|yawe)\b/)) {
    const name = phrase(tokens.filter((t) => t.value === undefined && !/^(set|correct|change|weka|rekebisha|to|iwe|kuwa|ziwe|yawe|at)$/.test(t.text)));
    return name ? { intent: "set_stock", product: name, quantity: numbers[0]! } : unknown;
  }

  const saleWord = /^(sold|sell|sale|nimeuza|uza|niliuza|nimeuzia|tumeuza|uuzaji)$/;
  const stockWord = /^(add|added|received|receive|bought|buy|restock|restocked|ongeza|nimeongeza|nimenunua|nimepokea|pokea|nimeleta)$/;
  if (!asks && tokens.some((t) => saleWord.test(t.text))) {
    if (past) return { intent: "past_date" };
    const items = readItems(after(tokens, saleWord));
    return items.length ? { intent: "record_sale", items } : unknown;
  }
  if (!asks && tokens.some((t) => stockWord.test(t.text))) {
    const items = readItems(after(tokens, stockWord));
    return items.length ? { intent: "add_stock", items } : unknown;
  }

  if (has(text, /\b(how many|how much|do i have|left|remaining|in stock|stock of|check|ngapi|zimebaki|imebaki|yamebaki|nina|kiasi gani|hisa ya)\b/)) {
    const name = phrase(tokens.filter((t) => t.value === undefined && !/^(what|check|je|tell|niambie|angalia)$/.test(t.text)));
    if (name) return { intent: "check_stock", product: name };
  }
  return unknown;
}
