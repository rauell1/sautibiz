import { matchProduct } from "./language/match";
import { readDebt } from "./language/debts";
import { parseCommand, readDecision, readQuantity } from "./language/parse";
import { readShortcut } from "./language/setup";
import { GOODS } from "./samples";
import { speaker, type SaleLine } from "./say";
import type { Lang, Product, SpokenItem } from "./types";
import { front } from "./ui";

export interface TrialReply { text: string; aloud?: string; kind: "answer" | "question" | "saved"; confirm?: boolean; options?: string[]; expectsAnswer: boolean }

/**
 * The assistant on the home page. It uses the same built-in language rules as
 * the app, but runs in the browser with pretend goods: nothing is sent or saved.
 */
export function createTrial(lang: Lang): (text: string) => TrialReply {
  const say = speaker(lang, "KES");
  const t = front(lang);
  const products: Product[] = GOODS.map(([en, sw, unit, price, cost, stock, lowStockAt, aliases]) => ({
    id: en, name: lang === "sw" ? sw : en, aliases, unit, priceCents: price * 100, costCents: cost * 100, stock, lowStockAt,
  }));
  let asked: SaleLine[] | null = null;
  let missing: { items: SpokenItem[]; at: number } | null = null;
  let salesCents = 0;
  let saleCount = 0;

  const answer = (text: string): TrialReply => ({ text, kind: "answer", expectsAnswer: false });
  const total = (lines: SaleLine[]) => lines.reduce((sum, line) => sum + line.totalCents, 0);
  const low = (some = products) => some.filter((p) => p.stock <= p.lowStockAt);

  const sell = (items: SpokenItem[]): TrialReply => {
    const lines: SaleLine[] = [];
    for (const [at, item] of items.entries()) {
      const product = matchProduct(item.product, products).products[0];
      if (!product) return answer(t.trialStart);
      if (item.quantity === null) {
        missing = { items, at };
        return { text: say.askQuantity(product), kind: "question", options: ["1", "2", "3", "5"], expectsAnswer: true };
      }
      if (!(item.quantity > 0)) return answer(say.badNumber());
      if (item.quantity > product.stock) return answer(say.notEnough(product));
      lines.push({ product, quantity: item.quantity, totalCents: item.totalCents ?? Math.round(product.priceCents * item.quantity) });
    }
    if (!lines.length) return answer(t.trialStart);
    asked = lines;
    return { text: say.askSale(lines, total(lines)), aloud: say.askSaleAloud(lines, total(lines)), kind: "question", confirm: true, expectsAnswer: true };
  };

  return (text) => {
    const decision = readDecision(text);
    if (asked && decision) {
      const lines = asked;
      asked = null;
      if (decision === "no") return answer(say.cancelled());
      for (const line of lines) line.product.stock -= line.quantity;
      salesCents += total(lines);
      saleCount += 1;
      return { text: `${say.savedSale(lines, total(lines), low(lines.map((l) => l.product)))} ${t.trialSaved}`, kind: "saved", expectsAnswer: false };
    }
    const quantity = missing && readQuantity(text);
    if (missing && quantity !== null) {
      const { items, at } = missing;
      missing = null;
      return sell(items.map((item, index) => (index === at ? { ...item, quantity } : item)));
    }
    asked = missing = null;
    if (readShortcut(text) === "today") return answer(say.today({ salesCents, saleCount, low: low(), stock: products }, 0));
    if (readDebt(text)) return answer(t.trialMore);
    const command = parseCommand(text);
    switch (command.intent) {
      case "record_sale":
        return sell(command.items);
      case "check_stock":
      case "check_price": {
        const product = matchProduct(command.product, products).products[0];
        if (!product) return answer(t.trialStart);
        return answer(command.intent === "check_stock" ? say.stock(product) : say.price(product));
      }
      case "low_stock":
        return answer(say.low(low()));
      case "today":
      case "sales_summary":
        return answer(say.today({ salesCents, saleCount, low: low(), stock: products }, 0));
      case "unknown":
        return answer(say.unknown());
      default:
        return answer(t.trialMore);
    }
  };
}
