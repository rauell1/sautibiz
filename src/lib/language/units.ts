import type { Lang } from "../types";

interface Unit {
  en: [one: string, many: string];
  /** Kiswahili singular and plural, each with the connector its noun class takes. */
  sw: [one: string, oneOf: string, many: string, manyOf: string];
  heard: string[];
}

export const UNITS: Record<string, Unit> = {
  piece: { en: ["piece", "pieces"], sw: ["kipande", "cha", "vipande", "vya"], heard: ["pc", "pcs", "item", "items"] },
  packet: { en: ["packet", "packets"], sw: ["pakiti", "ya", "pakiti", "za"], heard: ["pack", "packs", "pkt", "pkts", "paketi"] },
  kilogram: { en: ["kilogram", "kilograms"], sw: ["kilo", "ya", "kilo", "za"], heard: ["kg", "kgs", "kilos"] },
  litre: { en: ["litre", "litres"], sw: ["lita", "ya", "lita", "za"], heard: ["l", "ltr", "ltrs", "liter", "liters"] },
  bottle: { en: ["bottle", "bottles"], sw: ["chupa", "ya", "chupa", "za"], heard: [] },
  loaf: { en: ["loaf", "loaves"], sw: ["mkate", "wa", "mikate", "ya"], heard: [] },
  bar: { en: ["bar", "bars"], sw: ["mche", "wa", "miche", "ya"], heard: [] },
  tin: { en: ["tin", "tins"], sw: ["kopo", "la", "makopo", "ya"], heard: ["can", "cans"] },
  box: { en: ["box", "boxes"], sw: ["sanduku", "la", "masanduku", "ya"], heard: ["carton", "cartons", "boksi"] },
  bag: { en: ["bag", "bags"], sw: ["mfuko", "wa", "mifuko", "ya"], heard: ["sack", "sacks", "gunia", "magunia"] },
  tray: { en: ["tray", "trays"], sw: ["trei", "ya", "trei", "za"], heard: ["treyi"] },
  crate: { en: ["crate", "crates"], sw: ["kreti", "ya", "kreti", "za"], heard: [] },
  sachet: { en: ["sachet", "sachets"], sw: ["sacheti", "ya", "sacheti", "za"], heard: [] },
};

// "mkate" is also the word for bread, so it is not treated as a unit when heard.
const NOT_UNITS_WHEN_HEARD = new Set(["mkate", "mikate"]);

const byWord = new Map<string, string>();
for (const [key, unit] of Object.entries(UNITS)) {
  for (const word of [...unit.en, unit.sw[0], unit.sw[2], ...unit.heard]) {
    if (!NOT_UNITS_WHEN_HEARD.has(word)) byWord.set(word, key);
  }
}

export const unitFromWord = (word: string): string | undefined => byWord.get(word);

export function formatNumber(value: number): string {
  return value.toLocaleString("en-KE", { maximumFractionDigits: 3 });
}

/** "3 packets", or "pakiti 3" in Kiswahili. */
export function amountOf(quantity: number, unit: string, lang: Lang): string {
  const known = UNITS[unit];
  const n = formatNumber(quantity);
  if (lang === "sw") return `${known ? (quantity === 1 ? known.sw[0] : known.sw[2]) : unit} ${n}`;
  return `${n} ${known ? (quantity === 1 ? known.en[0] : known.en[1]) : unit}`;
}

/** "3 packets of Sugar", or "pakiti 3 za Sukari" in Kiswahili. */
export function amountOfProduct(quantity: number, unit: string, name: string, lang: Lang): string {
  const known = UNITS[unit];
  if (lang === "en") return `${amountOf(quantity, unit, lang)} of ${name}`;
  return `${amountOf(quantity, unit, lang)} ${known ? (quantity === 1 ? known.sw[1] : known.sw[3]) : "ya"} ${name}`;
}

/** "packets of Sugar", or "pakiti ngapi za Sukari" in Kiswahili: the middle of a "how many" question. */
export function howMany(unit: string, name: string, lang: Lang): string {
  const known = UNITS[unit];
  if (lang === "en") return `How many ${known ? known.en[1] : unit} of ${name}`;
  const units = known ? known.sw[2] : unit;
  return `${units[0]!.toUpperCase()}${units.slice(1)} ngapi ${known ? known.sw[3] : "za"} ${name}`;
}

export function unitName(unit: string, lang: Lang): string {
  const known = UNITS[unit];
  return known ? (lang === "sw" ? known.sw[0] : known.en[0]) : unit;
}
