import type { Database, Queryable, Row } from "./db";
import { readInquiry } from "./ai";
import { productsMentioned } from "./language/match";
import { tokenize } from "./language/numbers";
import { unitName } from "./language/units";
import { list, money } from "./say";
import { listProducts } from "./shop";
import type { Business, Lang, Product } from "./types";
import { sendWhatsApp } from "./whatsapp";

export interface CustomerMessage {
  id: string;
  channel: "whatsapp" | "practice";
  customerName: string;
  customerPhone: string;
  body: string;
  draft: string;
  reply: string | null;
  status: "waiting" | "sending" | "sent" | "dismissed";
  sentAutomatically: boolean;
  createdAt: string;
}

const toMessage = (r: Row): CustomerMessage => ({
  id: r.id as string,
  channel: r.channel as CustomerMessage["channel"],
  customerName: r.customer_name as string,
  customerPhone: r.customer_phone as string,
  body: r.body as string,
  draft: r.draft as string,
  reply: r.reply as string | null,
  status: r.status as CustomerMessage["status"],
  sentAutomatically: r.sent_automatically as boolean,
  createdAt: new Date(r.created_at as string).toISOString(),
});

const SWAHILI = /\b(habari|hujambo|mna|una|iko|ziko|bei|ngapi|gani|je|nataka|naomba|kuna|mko|shilingi|leo|tafadhali|asante|sasa|mambo)\b/i;
const ASKS = /\b(have|available|stock|price|cost|how much|sell|bei|mna|una|kuna|iko|ziko|ngapi|gani)\b/i;
const NEEDS_OWNER = /\b(deliver\w*|order|credit|discount|refund|return|complain\w*|bad|expired|spoil\w*|wrong|late|tomorrow|kesho|deni|punguz\w*|leta|letea|agiza|mbaya|imeharibika|rudisha)\b/i;

/** Writes a reply from the shop's real stock and prices. */
export function draftReply(products: Product[], lang: Lang, currency: string): string {
  if (!products.length) {
    return lang === "sw"
      ? "Habari! Asante kwa ujumbe wako. Tutakujibu hivi karibuni."
      : "Hello! Thank you for your message. We will get back to you shortly.";
  }
  const priced = (p: Product) =>
    lang === "sw"
      ? `${p.name} kwa ${money(p.priceCents, currency)} kwa ${unitName(p.unit, lang)}`
      : `${p.name} at ${money(p.priceCents, currency)} per ${unitName(p.unit, lang)}`;
  const here = products.filter((p) => p.stock > 0).map(priced);
  const gone = products.filter((p) => p.stock <= 0).map((p) => p.name);
  const parts = [lang === "sw" ? "Habari!" : "Hello!"];
  if (here.length) parts.push(lang === "sw" ? `Ndiyo, tuna ${list(here, lang)}.` : `Yes, we have ${list(here, lang)}.`);
  if (gone.length) parts.push(lang === "sw" ? `Samahani, ${list(gone, lang)} imeisha kwa sasa.` : `Sorry, ${list(gone, lang)} ${gone.length > 1 ? "are" : "is"} out of stock right now.`);
  parts.push(lang === "sw" ? "Karibu!" : "You are welcome to visit us!");
  return parts.join(" ");
}

export function sortInquiry(body: string, products: Product[]): { products: Product[]; language: Lang; routine: boolean } {
  const found = productsMentioned(body, products);
  const hasNumber = tokenize(body).some((t) => t.value !== undefined);
  return {
    products: found,
    language: SWAHILI.test(body) ? "sw" : "en",
    routine: found.length > 0 && !hasNumber && ASKS.test(body) && !NEEDS_OWNER.test(body),
  };
}

/** Saves an incoming message with a suggested reply, and answers it if the owner's rules allow. */
export async function receiveMessage(
  db: Database,
  business: Business,
  m: { channel: "whatsapp" | "practice"; externalId?: string; name: string; phone: string; body: string },
): Promise<void> {
  const products = await listProducts(db, business.id);
  const rules = sortInquiry(m.body, products);
  const inquiry = (await readInquiry(db, business, m.body, products)) ?? rules;
  const draft = draftReply(inquiry.products, inquiry.language, business.currency);
  const rows = await db.query<{ id: string }>(
    `insert into messages (business_id, channel, external_id, customer_name, customer_phone, body, draft)
     values ($1, $2, $3, $4, $5, $6, $7) on conflict (external_id) do nothing returning id`,
    [business.id, m.channel, m.externalId ?? null, m.name.slice(0, 80) || m.phone, m.phone, m.body.slice(0, 2000), draft],
  );
  // WhatsApp repeats a delivery it thinks was missed. The second copy stops here.
  if (!rows[0]) return;
  // The built-in rules must agree too, so a cleverly worded message cannot talk its way into an automatic reply.
  const safe = !NEEDS_OWNER.test(m.body) && !tokenize(m.body).some((t) => t.value !== undefined);
  if (business.settings.autoReply && inquiry.routine && safe) {
    await sendReply(db, business.id, rows[0].id, draft, true);
  }
}

/** Includes a reply that was interrupted while sending, so no customer is forgotten. */
const WAITING = "(status = 'waiting' or (status = 'sending' and replied_at < now() - interval '2 minutes'))";

export async function countWaiting(db: Queryable, businessId: string): Promise<number> {
  const rows = await db.query<{ n: number }>(`select count(*)::int as n from messages where business_id = $1 and ${WAITING}`, [businessId]);
  return rows[0]!.n;
}

export async function listMessages(
  db: Queryable,
  businessId: string,
  status: "waiting" | "handled",
): Promise<CustomerMessage[]> {
  const rows = await db.query(
    status === "waiting"
      ? `select * from messages where business_id = $1 and ${WAITING} order by created_at limit 100`
      : "select * from messages where business_id = $1 and status in ('sent', 'dismissed') order by created_at desc limit 30",
    [businessId],
  );
  return rows.map(toMessage);
}

export type SendResult = "sent" | "failed" | "gone";

export async function sendReply(
  db: Queryable,
  businessId: string,
  id: string,
  text: string,
  automatic = false,
): Promise<SendResult> {
  // Claiming the message first means two quick presses send one reply.
  const rows = await db.query(
    `update messages set status = 'sending', replied_at = now() where business_id = $1 and id = $2 and ${WAITING} returning *`,
    [businessId, id],
  );
  if (!rows[0]) return "gone";
  const message = toMessage(rows[0]);
  if (message.channel === "whatsapp") {
    try {
      await sendWhatsApp(message.customerPhone, text);
    } catch (error) {
      console.error("WhatsApp reply failed:", error instanceof Error ? error.message : error);
      await db.query("update messages set status = 'waiting' where id = $1", [id]);
      return "failed";
    }
  }
  await db.query(
    "update messages set status = 'sent', reply = $2, sent_automatically = $3, replied_at = now() where id = $1",
    [id, text, automatic],
  );
  return "sent";
}

export async function dismissMessage(db: Queryable, businessId: string, id: string): Promise<void> {
  await db.query(
    `update messages set status = 'dismissed' where business_id = $1 and id = $2 and ${WAITING}`,
    [businessId, id],
  );
}
