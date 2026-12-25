import type { Product } from "./types";

/** Pictures of common goods, and the words that call for each. The first match wins, so narrower goods come first. */
const PICTURES = [
  ["bread", "bread loaf mkate mikate"],
  ["tomato", "tomato tomatoes nyanya"],
  ["onion", "onion onions kitunguu vitunguu"],
  ["banana", "banana bananas ndizi"],
  ["potato", "potato potatoes viazi waru"],
  ["eggs", "egg eggs yai mayai"],
  ["soap", "soap soaps sabuni detergent omo"],
  ["oil", "oil mafuta"],
  ["flour", "flour unga"],
  ["rice", "rice mchele"],
  ["salt", "salt chumvi"],
  ["tea", "tea majani chai"],
  ["soda", "soda sodas"],
  ["water", "water maji"],
  ["milk", "milk maziwa"],
  ["sugar", "sugar sukari"],
] as const;

const BY_UNIT: Record<string, "tin" | "sack"> = { tin: "tin", bag: "sack" };

export type Picture = (typeof PICTURES)[number][0] | "tin" | "sack" | "carton";

/** A picture that helps sighted owners find a product. Anything unusual is shown as a carton. */
export function pictureOf(product: Pick<Product, "name" | "aliases" | "unit">): Picture {
  for (const text of [product.name, ...product.aliases]) {
    const words = text.toLowerCase().split(/[^\p{L}]+/u);
    const found = PICTURES.find(([, called]) => called.split(" ").some((word) => words.includes(word)));
    if (found) return found[0];
  }
  return BY_UNIT[product.unit] ?? "carton";
}
