import type { Command } from "../types";
import { tokenize, words, type Token } from "./numbers";
import { MONEY, readItems } from "./parse";
import { unitFromWord } from "./units";

/*
 * Understands sentences about the debt book, such as "Mary took two packets of
 * sugar on credit", "Mary amelipa mia mbili" and "Who owes me money?". It runs
 * before the AI, because these sentences have few forms and a wrong name or
 * amount matters. Anything it is not sure about it leaves alone.
 */

const CREDIT = /\b(on|in) (credit|debt)\b|\bkwa (deni|mkopo)\b|\b(and |but )?(will|to) pay( me)? (later|tomorrow)\b|\b(na )?atalipa( baadaye| kesho)?\b/;
const NOT = /\b(not|didnt|hasnt|havent|never|dont|hajalipa|hajachukua|hakuchukua|hakulipa|hajakopa)\b/;
const PAST = /\b(yesterday|jana|juzi|last (week|month))\b/;
const LISTS = [
  /\bwho (still )?(owes|has not paid|hasnt paid|have not paid|took .*credit)\b/,
  /\b(how much|what) (money )?(am i|are we) (still )?owed\b/,
  /\b(how much|what) (money )?do (people|customers|they|my customers) (still )?owe\b/,
  /^((show|read|tell|list|check|hear|open|what are) )?(me )?(all )?(my |the |our )?(debts?|debtors|debt book|customers who owe me)$/,
  /\bnani\b.*\b(deni|madeni|anadaiwa|wanadaiwa|namdai|ninamdai|hajalipa|hawajalipa|amekopa)\b/,
  /\bwadeni\b/,
  /^(soma |nisomee |onyesha |nionyeshe |orodha ya )?(daftari la )?madeni( yangu| yote| yako)?$/,
  /\bnawadai\b.*\b(ngapi|gani)\b|\bwateja\b.*\b(wanadaiwa|wana deni|wana madeni)\b/,
];
const QUESTIONS = [
  /^(?:tell me |check |and )?(?:how much|what) (?:money )?(?:does|did|do|is) (.+?) (?:still )?(?:owe|owing)\b/,
  /^does (.+?) (?:still )?owe\b/,
  /^(?:what is |check |show me |tell me )?(.+?) (?:debt|balance)$/,
  /^(?:je )?(?:ni)?namdai (.+?)(?: shilingi| pesa)? (?:ngapi|kiasi gani)$/,
  /^(?:je )?(.+?) (?:bado )?(?:ana deni|anadaiwa)(?: la| lake)?(?: ni)?(?: shilingi| pesa)?(?: ngapi| gani| kiasi gani)?$/,
  /^(?:je )?deni la (.+?)(?: ni)?(?: shilingi| pesa)?(?: ngapi| gani| kiasi gani)?$/,
];
const PAID = /^(.+?) (?:has |have )?(?:just |already )?(?:paid|repaid|cleared|settled|amelipa|amenilipa|ameshalipa|kalipa|alilipa)\b(.*)$/;
const RECEIVED = /^(?:i |we )?(?:have )?(?:just )?(?:received|got|collected|nimepokea|nimepata) (.+?) (?:from|kutoka kwa) (.+)$/;
const OWES = /^(.+?) (?:now |still |sasa )?(?:owes|ana deni|anadaiwa|borrowed|amekopa|kakopa|has borrowed)(?: me| us| la| ya)?(?: for)?\b(.*)$/;
const TOOK = /^(.+?) (?:has |have )?(?:just )?(?:took|taken|bought|got|picked|amechukua|amenunua|kachukua)\b(.*)$/;
const LENT = /^(?:i |we )?(?:have )?(?:just )?(?:lent|loaned|nimemkopesha|nimekopesha|tumemkopesha|namdai|ninamdai) (.+)$/;
const GAVE = /^(?:i |we )?(?:have )?(?:just )?(?:gave|given|nimempa|nimemuuzia|nimemwuzia|nimeuzia) (.+)$/;
const SOLD_TO = /^(?:i |we )?(?:have )?(?:just )?(?:sold|sell|gave|nimeuza|uza) (.+) (?:to|kwa) ([a-z ]+)$/;

const PAYMENT_WORDS = new Set([
  "me", "back", "the", "all", "everything", "debt", "his", "her", "their", "full", "in", "whole", "of", "off", "balance", "today", "now",
  "cash", "money", "it", "by", "mpesa", "pesa", "deni", "lake", "lote", "yote", "zote", "la", "ya", "leo", "sasa", "kwa", "a",
]);
const SMALL = new Set(["the", "a", "my", "customer", "mteja", "wangu", "has", "have", "just", "today", "leo", "still", "please", "tafadhali", "now", "sasa", "bado", "that", "je", ","]);
/** Words that cannot name a customer. "I paid" and "rent paid" are the shop's own spending. */
const NOBODY = /^(i|we|you|it|have|who|what|how|nani|nini|people|customers|they|he|she|yeye|wao|rent|transport|electricity|power|water|salary|wages|tax|kodi|umeme|maji|mshahara|total|sales|mauzo)$/;

function nameFrom(tokens: Token[]): string | null {
  if (tokens.some((t) => t.value !== undefined)) return null;
  const parts = tokens.map((t) => t.text).filter((w) => !SMALL.has(w));
  if (!parts.length || parts.length > 3 || parts.some((w) => NOBODY.test(w) || MONEY.has(w) || unitFromWord(w))) return null;
  return parts.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ").slice(0, 80);
}
const named = (text: string | undefined) => nameFrom(tokenize(text ?? ""));

/** Splits "mary two packets of sugar", and "mary sukari mbili", where the number comes last. */
function splitName(text: string): [string, string] | null {
  const tokens = tokenize(text);
  const at = tokens.findIndex((t) => t.value !== undefined || unitFromWord(t.text) || t.text === "a" || t.text === "an");
  if (at < 1) return null;
  const more = tokens.slice(at + 1).some((t) => t.value === undefined && !MONEY.has(t.text) && !SMALL.has(t.text));
  const before = tokens.slice(0, at).filter((t) => !MONEY.has(t.text) && !SMALL.has(t.text));
  const end = more || before.length === 1 ? at : 1;
  return [tokens.slice(0, end).filter((t) => !MONEY.has(t.text)).map((t) => t.text).join(" "), tokens.slice(end).map((t) => t.text).join(" ")];
}

export function readDebt(input: string): Command | null {
  const heard = words(input.replace(/['\u2019]s\b/gi, "")).join(" ").replace(/( ,)+$/, "");
  const said = heard.replace(/ ,/g, "");
  if (LISTS.some((pattern) => pattern.test(said))) return { intent: "list_debts" };
  const amounts = tokenize(said).filter((t) => t.value !== undefined);
  if (!amounts.length) {
    for (const pattern of QUESTIONS) {
      const customer = named(pattern.exec(said)?.[1]);
      if (customer) return { intent: "check_debt", customer };
    }
  }
  if (NOT.test(said) || /\b(how|what|which|ngapi|gani|nani|nini)\b/.test(said)) return null;
  const change = readChange(heard);
  return change && PAST.test(said) ? { intent: "past_date" } : change;
}

function readChange(heard: string): Command | null {
  const received = RECEIVED.exec(heard);
  const paid = received ? [received[0], received[2], received[1]] : PAID.exec(heard);
  if (paid) {
    const customer = named(paid[1]);
    const rest = tokenize(paid[2] ?? "");
    const numbers = rest.filter((t) => t.value !== undefined);
    const other = rest.some((t) => t.value === undefined && !PAYMENT_WORDS.has(t.text) && !MONEY.has(t.text) && t.text !== ",");
    if (!customer || other || numbers.length > 1 || (received && !numbers.length)) return null;
    return { intent: "record_payment", customer, amountCents: numbers[0] ? Math.round(numbers[0].value! * 100) : null };
  }

  const credit = CREDIT.test(heard);
  const text = heard.replace(CREDIT, " ").replace(/\b(pesa|cash|money|worth)\b/g, " ").replace(/\s+/g, " ").trim();
  let found: [string, string] | null = null;
  const owes = OWES.exec(text) ?? (credit ? TOOK.exec(text) : null);
  if (owes) found = [owes[1]!, owes[2]!];
  const lent = LENT.exec(text);
  if (!found && lent) found = splitName(lent[1]!);
  if (!found && credit) {
    const sold = SOLD_TO.exec(text);
    const gave = GAVE.exec(text);
    if (sold) found = [sold[2]!, sold[1]!];
    else if (gave) found = splitName(gave[1]!);
  }
  if (!found) return null;
  const customer = named(found[0]);
  if (!customer) return null;
  const rest = tokenize(found[1]);
  const items = readItems(rest);
  if (items.length) return { intent: "record_sale", items, customer };
  const numbers = rest.filter((t) => t.value !== undefined);
  return numbers.length === 1 ? { intent: "record_debt", customer, amountCents: Math.round(numbers[0]!.value! * 100) } : null;
}
