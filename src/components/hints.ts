import type { Product } from "@/lib/types";

/** The words this shop uses, so speech recognition can expect them. */
let hints: string[] = [];
export const setHints = (products: Pick<Product, "name" | "aliases">[]) => { hints = [...new Set(products.flatMap((p) => [p.name, ...p.aliases]))]; };
export const hintsFor = () => hints.slice(0, 200);

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Speech recognition offers several guesses, the likeliest first. "I sold three packets of sugar" beats
 * "I sold three packets of shoulder" in a shop that sells sugar. Without a difference, the first one stays.
 */
export function pickHeard(guesses: string[], names: string[]): string {
  const known = new Set(names.flatMap(words).filter((w) => w.length > 2));
  const score = (guess: string) => new Set(words(guess).filter((w) => known.has(w) || (w.endsWith("s") && known.has(w.slice(0, -1))))).size;
  return guesses.reduce((best, guess) => (score(guess) > score(best) ? guess : best), guesses[0] ?? "");
}
