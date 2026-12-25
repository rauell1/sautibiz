import { getDb } from "@/lib/db";
import { exportRecords, RECORDS, type Records } from "@/lib/export";
import { currentBusiness } from "@/lib/session";

export async function GET(request: Request) {
  const business = await currentBusiness();
  if (!business) return new Response(null, { status: 401 });
  const what = new URL(request.url).searchParams.get("what") as Records;
  if (!RECORDS.includes(what)) return new Response(null, { status: 404 });
  return new Response(await exportRecords(await getDb(), business, what), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sautibiz-${what}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
