import type { Queryable } from "./db";
import { listCustomers } from "./debts";
import { unitName } from "./language/units";
import { listHistory, listProducts } from "./shop";
import type { Business } from "./types";
import { ui } from "./ui";

export const RECORDS = ["history", "stock", "debts"] as const;
export type Records = (typeof RECORDS)[number];

/** One spreadsheet cell. Text that a spreadsheet would run as a formula is made plain. */
export function cell(value: string | number): string {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The owner's records as a table that any spreadsheet program opens. */
export async function exportRecords(db: Queryable, business: Business, records: Records): Promise<string> {
  const lang = business.settings.language;
  const t = ui(lang);
  // Swedish dates are written 2027-01-08 14:05, which every spreadsheet understands.
  const time = new Intl.DateTimeFormat("sv-SE", { timeZone: business.timezone, dateStyle: "short", timeStyle: "short" });
  const rows: (string | number)[][] = [];
  if (records === "stock") {
    rows.push([t.product, t.unit, t.price, t.cost, t.inStock, t.lowAt]);
    for (const p of await listProducts(db, business.id)) {
      rows.push([p.name, unitName(p.unit, lang), p.priceCents / 100, p.costCents === null ? "" : p.costCents / 100, p.stock, p.lowStockAt]);
    }
  } else if (records === "debts") {
    rows.push([t.customer, t.owes, t.lastChange]);
    for (const c of await listCustomers(db, business.id)) rows.push([c.name, c.owedCents / 100, c.lastAt ? time.format(new Date(c.lastAt)) : ""]);
  } else {
    rows.push([t.date, t.entry, t.customer, t.details, t.amount, t.undone]);
    for (const e of await listHistory(db, business.id, { limit: 100_000 })) {
      rows.push([
        time.format(new Date(e.createdAt)), e.onCredit ? t.creditSale : t.kinds[e.kind], e.customer ?? "",
        e.items.map((i) => `${i.name} ${i.delta}`).join("; ") || e.note, e.totalCents / 100, e.voided ? t.yes : "",
      ]);
    }
  }
  // The mark at the start tells Excel that the text is UTF-8.
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
