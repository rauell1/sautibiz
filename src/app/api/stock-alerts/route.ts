import { getDb } from "@/lib/db";
import { currentBusiness } from "@/lib/session";
import { lowItems } from "@/lib/low";
import { listProducts } from "@/lib/shop";

/** What is running low. The Android app asks now and then, to notice sales made on other devices. */
export async function GET() {
  const business = await currentBusiness();
  if (!business) return Response.json({ error: "signed_out" }, { status: 401 });
  const { language } = business.settings;
  const items = lowItems(await listProducts(await getDb(), business.id), language);
  return Response.json({ shop: business.id, language, items }, { headers: { "Cache-Control": "no-store" } });
}
