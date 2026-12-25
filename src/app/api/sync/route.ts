import { getDb } from "@/lib/db";
import { currentBusiness } from "@/lib/session";
import { SyncBody, syncChanges } from "@/lib/sync";

export const maxDuration = 60;

/** Receives what was recorded while a phone had no internet. */
export async function POST(request: Request) {
  const business = await currentBusiness();
  if (!business) return Response.json({ error: "signed_out" }, { status: 401 });
  const body = SyncBody.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    console.error("A phone sent changes that could not be read:", body.error.issues.slice(0, 3));
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  // Somebody else has signed in on this phone. These changes wait for their own shop.
  if (body.data.shop !== business.id) return Response.json({ error: "other_shop" }, { status: 409 });
  return Response.json(await syncChanges(await getDb(), business, body.data));
}
