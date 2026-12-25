import { words } from "./numbers";
import { unitFromWord } from "./units";

const LINKING = new Set(["of", "the", "a", "an", "za", "ya", "la", "wa", "cha", "vya", "my", "some", ","]);

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(oes|xes|ches|shes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** The words that identify a product: no units, no linking words, singular. */
export function nameWords(text: string): string[] {
  const all = words(text).filter((w) => !LINKING.has(w));
  const core = all.filter((w) => !unitFromWord(w));
  return (core.length ? core : all).map(stem);
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}

const SURE = 3;

function score(spoken: string[], name: string[]): number {
  if (!spoken.length || !name.length) return 0;
  const inName = spoken.every((w) => name.includes(w));
  const inSpoken = name.every((w) => spoken.includes(w));
  if (inName && inSpoken) return 4;
  if (inName) return SURE; // "oil" for "Cooking oil"
  if (inSpoken) return 2; // "brown sugar" when the shop only has "Sugar"
  const a = spoken.join("");
  const b = name.join("");
  const allowed = Math.min(a.length, b.length) >= 7 ? 2 : Math.min(a.length, b.length) >= 4 ? 1 : 0;
  return allowed && distance(a, b) <= allowed ? 1 : 0;
}

export interface Match<P> {
  products: P[];
  /** False for a likely but uncertain match, which is always read back before saving. */
  sure: boolean;
}

/** Finds the products that best fit what was said. More than one means the owner has to choose. */
export function matchProduct<P extends { name: string; aliases: string[] }>(spoken: string, products: P[]): Match<P> {
  const said = nameWords(spoken);
  let best = 0;
  let found: P[] = [];
  for (const product of products) {
    const points = Math.max(...[product.name, ...product.aliases].map((n) => score(said, nameWords(n))));
    if (points > best) {
      best = points;
      found = [product];
    } else if (points > 0 && points === best) {
      found.push(product);
    }
  }
  return { products: found, sure: best >= SURE };
}

/** Finds the customers a spoken name may mean. "Mary Atieno" is somebody else when the book only has "Mary". */
export function matchCustomer<C extends { name: string }>(spoken: string, customers: C[]): C[] {
  const said = nameWords(spoken);
  const scored = customers.map((customer) => {
    const name = nameWords(customer.name);
    const points = score(said, name);
    return { customer, points: points === 1 && said.length !== name.length ? 0 : points };
  }).filter(({ points }) => points > 0 && points !== 2);
  const best = Math.max(...scored.map(({ points }) => points));
  return scored.filter(({ points }) => points === best).map(({ customer }) => customer);
}

/** Finds every product mentioned anywhere in a longer message. */
export function productsMentioned<P extends { name: string; aliases: string[] }>(text: string, products: P[]): P[] {
  const said = new Set(nameWords(text));
  const hits = products
    .map((product) => ({
      product,
      size: Math.max(
        0,
        ...[product.name, ...product.aliases].map((n) => {
          const parts = nameWords(n);
          return parts.length && parts.every((w) => said.has(w)) ? parts.length : 0;
        }),
      ),
    }))
    .filter((hit) => hit.size > 0);
  // "brown sugar" should not also report plain "sugar".
  return hits
    .filter(
      (hit) =>
        !hits.some(
          (other) =>
            other.size > hit.size &&
            nameWords(hit.product.name).every((w) => nameWords(other.product.name).includes(w)),
        ),
    )
    .map((hit) => hit.product);
}
