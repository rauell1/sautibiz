import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    // Also fails when the newest migration has not been applied.
    await db.query("select recovery_hash from businesses limit 1");
    await db.query("select customer_id, on_credit from transactions limit 1");
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Health check failed:", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
