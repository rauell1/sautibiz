import { readDebt } from "./debts";
import { tokenize, type Token } from "./numbers";
import { FILLER, JOINERS, MONEY, parseCommand, readDecision } from "./parse";
import { unitFromWord } from "./units";

/*
 * Understands the short answers people give while setting up their shop, such as
 * "sugar and bread", "160 shillings per packet" or "I have twenty".
 */

export interface Goods {
  name: string;
  unit?: string;
  priceCents?: number;
  stock?: number;
}

const SETUP = /^((please )?(set ?up|start|open) (my |the )?(shop|business|products|stock)|((help|let) me )?add (a |my |some |new )*products?|(nisaidie )?(kuanda[al]ia|niandalie|andaa|anza|anzisha|panga) (duka|bidhaa)( langu| zangu)?|(ongeza|weka|sajili) bidhaa( zangu| mpya)?)$/;
const TODAY = /^(how is|hows|how are) (my |the )?(shop|business|things|day)( doing| going)?( today)?$|^(duka|biashara|siku)( langu| yangu)? (linaendeleaje|inaendeleaje|liko vipi|iko vipi)( leo)?$/;
const FINISHED = /^((i am |im |we are )?(finish|finished|done)( now)?|(that is|thats) (all|it)|(nothing|no more|none)( else)?|stop|cancel|nimemaliza|tumemaliza|maliza|basi|hakuna( kingine| nyingine| zaidi)?|(ni )?hayo tu|acha|ghairi|sitisha)$/;
const SKIP = /^(skip|next|ruka|inayofuata)( it| this| this one| hii| hiyo)?$/;
const NONE = /^(i have |nina )?(none|nothing|no stock|hakuna|sina)( left| yet| now| bado| sasa)?$/;
const SELLS = /^\s*(ok(ay)?[, ]+)?((i|we|my shop) (also )?(sells?|have|stock)|i am selling|(add|new)( a| the)?( new)? products?|(pia )?(ni|tu)?nauza( pia)?|(ongeza|weka) bidhaa( mpya)?)\s+/i;

const plain = (text: string) => tokenize(text).map((t) => t.text).filter((w) => w !== ",").join(" ");

export function readShortcut(text: string): "setup" | "today" | null {
  const said = plain(text);
  return SETUP.test(said) ? "setup" : TODAY.test(said) ? "today" : null;
}

const EDGES = new Set([...FILLER, ...MONEY, "per", "each", "at", "for", "kwa", "bei", "price", "costs", "cost", "kila", "also", "pia", "then", "na", "and"]);

/** The name inside some words. Joining words in the middle stay, as in "mafuta ya kupikia". */
function nameIn(words: string[]): string {
  const edge = (w: string | undefined) => w !== undefined && (EDGES.has(w) || Boolean(unitFromWord(w)));
  let [from, to] = [0, words.length];
  while (from < to && edge(words[from])) from += 1;
  while (to > from && edge(words[to - 1])) to -= 1;
  const name = words.slice(from, to).join(" ");
  return to - from > 5 || !name ? "" : (name[0]!.toUpperCase() + name.slice(1)).slice(0, 80);
}

/** Numbers and units in one part of an answer. Only a number with a money word is a price. */
function details(tokens: Token[]): Omit<Goods, "name"> & { numbers: number[] } {
  const found: Omit<Goods, "name"> & { numbers: number[] } = { numbers: [] };
  tokens.forEach((token, i) => {
    found.unit ??= unitFromWord(token.text);
    if (token.value === undefined) return;
    found.numbers.push(token.value);
    const [before, after] = [tokens[i - 1]?.text ?? "", tokens[i + 1]?.text ?? ""];
    if (MONEY.has(before) || MONEY.has(after)) found.priceCents ??= Math.round(token.value * 100);
    // In Kiswahili the unit comes first: "pakiti 20".
    else if (unitFromWord(after) || unitFromWord(before)) found.stock ??= token.value;
  });
  return found;
}

/** Reads "sugar, bread and milk" or "sugar at 160 shillings, 20 packets". */
export function readGoods(text: string): Goods[] {
  const parts: Token[][] = [[]];
  for (const token of tokenize(text.replace(SELLS, ""))) {
    if (JOINERS.has(token.text)) parts.push([]);
    else parts.at(-1)!.push(token);
  }
  const goods: Goods[] = [];
  for (const part of parts) {
    const { numbers: _, ...known } = details(part);
    const spans: string[][] = [[]];
    for (const token of part) token.value === undefined ? spans.at(-1)!.push(token.text) : spans.push([]);
    const name = spans.map(nameIn).find(Boolean);
    const last = goods.at(-1);
    if (name) goods.push({ name, ...known });
    else if (last) {
      last.unit ??= known.unit;
      last.priceCents ??= known.priceCents;
      last.stock ??= known.stock;
    }
  }
  return goods.slice(0, 20);
}

export type SetupStep = "name" | "price" | "stock";
export type SetupAnswer =
  | { is: "goods"; goods: Goods[] }
  | { is: "price"; priceCents: number; unit?: string; stock?: number }
  | { is: "stock"; stock: number; unit?: string }
  | { is: "finished" | "skip" | "unclear" | "another request" };

const ANSWERS = new Set(["unknown", "add_product", "past_date"]);

/** Works out what an answer means for the question that was asked. */
export function readSetupAnswer(step: SetupStep, text: string): SetupAnswer {
  const said = plain(text);
  const tokens = tokenize(text);
  if (step === "stock" && NONE.test(said)) return { is: "stock", stock: 0 };
  if (FINISHED.test(said)) return { is: "finished" };
  if (SKIP.test(said)) return { is: "skip" };
  const decision = readDecision(text);
  if (decision === "no") return { is: step === "name" ? "finished" : "skip" };
  if (decision === "yes") return { is: "unclear" };

  if (readDebt(text)) return { is: "another request" };

  const found = details(tokens);
  const { intent } = parseCommand(text.replace(SELLS, ""));
  const fits = ANSWERS.has(intent) || (found.numbers.length > 0 && (/^check_/.test(intent) || (step === "stock" && intent === "add_stock")));
  if (!fits) return { is: "another request" };

  if (step === "name") {
    const goods = readGoods(text);
    return goods.length ? { is: "goods", goods } : { is: "unclear" };
  }
  const only = found.numbers.length === 1 ? found.numbers[0]! : null;
  if (step === "price") {
    const priceCents = only !== null ? Math.round(only * 100) : found.priceCents;
    const stock = only === null ? found.stock : undefined;
    return priceCents ? { is: "price", priceCents, unit: found.unit, stock } : { is: "unclear" };
  }
  return only !== null ? { is: "stock", stock: only, unit: found.unit } : { is: "unclear" };
}
