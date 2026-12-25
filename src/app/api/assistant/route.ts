import { z } from "zod";
import { respond } from "@/lib/assistant";
import { getDb } from "@/lib/db";
import { speaker } from "@/lib/say";
import { currentBusiness } from "@/lib/session";

export const maxDuration = 30;

const Body = z.object({
  text: z.string().trim().min(1).max(500),
  requestId: z.uuid().optional(),
  actionId: z.uuid().optional(),
  /** A button on the stock page: sell or add one product, with the quantity still to be asked. */
  quick: z.object({ do: z.enum(["sale", "stock"]), productId: z.uuid() }).optional(),
});

export async function POST(request: Request) {
  const business = await currentBusiness();
  if (!business) return Response.json({ error: "signed_out" }, { status: 401 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    return Response.json(await respond(await getDb(), business, body.data));
  } catch (error) {
    console.error("The assistant failed:", error);
    const text = speaker(business.settings.language, business.currency).failed();
    return Response.json({ text, kind: "problem", expectsAnswer: false });
  }
}
