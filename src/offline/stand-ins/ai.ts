import type { Queryable } from "@/lib/db";
import { readDebt } from "@/lib/language/debts";
import { parseCommand } from "@/lib/language/parse";
import type { Business, Command, Product } from "@/lib/types";

/* Without internet there is no AI, so the built-in parser does all the work. */

export async function interpret(_db: Queryable, _business: Business, text: string, _products: Product[]): Promise<Command> {
  return readDebt(text) ?? parseCommand(text);
}
