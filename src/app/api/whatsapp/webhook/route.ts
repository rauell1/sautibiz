import { businessByLogin } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { receiveMessage } from "@/lib/messages";
import { readWebhook, signatureIsValid } from "@/lib/whatsapp";

export const maxDuration = 60;

/** Meta calls this once, when the webhook is set up. */
export function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token || query.get("hub.mode") !== "subscribe" || query.get("hub.verify_token") !== token) {
    return new Response("Forbidden", { status: 403 });
  }
  return new Response(query.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
}

export async function POST(request: Request) {
  const { WHATSAPP_APP_SECRET: secret, WHATSAPP_PHONE_NUMBER_ID: number, WHATSAPP_SHOP_LOGIN: login } = process.env;
  if (!secret || !number || !login) return new Response("WhatsApp is not configured", { status: 503 });
  const raw = await request.text();
  if (!signatureIsValid(raw, request.headers.get("x-hub-signature-256"), secret)) {
    return new Response("Bad signature", { status: 401 });
  }
  const db = await getDb();
  const business = await businessByLogin(db, login);
  if (!business) {
    console.error("WHATSAPP_SHOP_LOGIN does not match any shop, so a message was refused.");
    return new Response("Shop not found", { status: 503 });
  }
  for (const message of readWebhook(JSON.parse(raw), number)) {
    await receiveMessage(db, business, { channel: "whatsapp", ...message });
  }
  return new Response("ok");
}
