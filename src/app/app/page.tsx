import { Talk } from "@/components/talk";
import { Today } from "@/components/today";
import { getDb } from "@/lib/db";
import { listCustomers, totalOwed } from "@/lib/debts";
import { countWaiting } from "@/lib/messages";
import { requireBusiness } from "@/lib/session";
import { getReport, getWeekSales } from "@/lib/shop";
import { fill, ui } from "@/lib/ui";

export default async function TalkPage() {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const db = await getDb();
  const report = await getReport(db, business, "today");
  const owed = totalOwed(await listCustomers(db, business.id));
  const waiting = await countWaiting(db, business.id);
  const week = await getWeekSales(db, business);
  const today = <Today t={t} business={business} report={report} week={week} owed={owed} waiting={waiting} />;
  return <Talk greeting={fill(t.greeting, { name: business.ownerName })} today={today} isNew={!report.stock.length} />;
}
