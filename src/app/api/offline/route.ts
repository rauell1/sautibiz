import { getDb } from "@/lib/db";
import { currentBusiness } from "@/lib/session";
import { takeSnapshot } from "@/lib/snapshot";

/** A copy of the shop, for the Android app to use when there is no internet. */
export async function GET() {
  const business = await currentBusiness();
  if (!business) return Response.json({ error: "signed_out" }, { status: 401 });
  return Response.json(await takeSnapshot(await getDb(), business), { headers: { "Cache-Control": "no-store" } });
}
