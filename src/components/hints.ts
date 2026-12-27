import { readDebt } from "@/lib/language/debts";
import { parseCommand, readDecision } from "@/lib/language/parse";
import type { Product } from "@/lib/types";

/** The words this shop uses, so speech recognition can expect them. */
let hints: string[] = [];
export const setHints = (products: Pick<Product, "name" | "aliases">[]) => { hints = [...new Set(products.flatMap((p) => [p.name, ...p.aliases]))]; };
export const hintsFor = () => hints.slice(0, 200);

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** 0 when a guess means nothing to the app, 2 when it says everything the app needs. */
function sense(guess: string): number {
  if (readDecision(guess)) return 2;
  const command = readDebt(guess) ?? parseCommand(guess);
  if (command.intent === "unknown") return 0;
  return "items" in command && command.items.some((item) => item.quantity === null) ? 1 : 2;
}

/**
 * Speech recognition offers several guesses, the likeliest first. "I sold three packets of sugar" beats
 * "I sold three packets of shoulder" in a shop that sells sugar, and "sold two sugar" beats "salt to sugar". Without a difference, the first one stays.
 */
export function pickHeard(guesses: string[], names: string[]): string {
  const known = new Set(names.flatMap(words).filter((w) => w.length > 2));
  const score = (guess: string) => new Set(words(guess).filter((w) => known.has(w) || (w.endsWith("s") && known.has(w.slice(0, -1))))).size;
  const better = (a: string, b: string) => score(a) - score(b) || sense(a) - sense(b);
  return guesses.reduce((best, guess) => (better(guess, best) > 0 ? guess : best), guesses[0] ?? "");
}
