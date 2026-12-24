import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** WhatsApp Cloud API. One phone number per deployment, linked to the shop in WHATSAPP_SHOP_LOGIN. */

const GRAPH = "https://graph.facebook.com/v23.0";

export async function sendWhatsApp(to: string, text: string): Promise<void> {
  const { WHATSAPP_ACCESS_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: number } = process.env;
  if (!token || !number) throw new Error("WhatsApp is not configured");
  const response = await fetch(`${GRAPH}/${number}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: text } }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`WhatsApp answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
}

/** Checks Meta's signature, which proves the request came from WhatsApp. */
export function signatureIsValid(rawBody: string, header: string | null, secret: string): boolean {
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`);
  const given = Buffer.from(header ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const Payload = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }).optional(),
            contacts: z.array(z.object({ wa_id: z.string().optional(), profile: z.object({ name: z.string().optional() }).optional() })).optional(),
            messages: z.array(z.object({ id: z.string(), from: z.string(), type: z.string(), text: z.object({ body: z.string() }).optional() })).optional(),
          }),
        }),
      ),
    }),
  ),
});

export function readWebhook(json: unknown, phoneNumberId: string) {
  const parsed = Payload.safeParse(json);
  if (!parsed.success) return [];
  return parsed.data.entry
    .flatMap((entry) => entry.changes)
    .filter((change) => change.value.metadata?.phone_number_id === phoneNumberId)
    .flatMap(({ value }) =>
      (value.messages ?? [])
        .filter((m) => m.type === "text" && m.text)
        .map((m) => ({
          externalId: m.id,
          phone: m.from,
          name: value.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ?? m.from,
          body: m.text!.body,
        })),
    );
}
