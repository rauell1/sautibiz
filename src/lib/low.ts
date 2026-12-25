import { amountOf } from "./language/units";
import type { Lang, Product } from "./types";

export interface LowItem { id: string; name: string; left: string }

/** The products at or below their warning level, in the words an alert uses. */
export const lowItems = (products: Product[], lang: Lang): LowItem[] =>
  products.filter((p) => p.stock <= p.lowStockAt).map((p) => ({ id: p.id, name: p.name, left: amountOf(p.stock, p.unit, lang) }));
