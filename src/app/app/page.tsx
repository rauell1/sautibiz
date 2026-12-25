import { Install } from "@/components/install";
import { insideApp } from "@/components/public-shell";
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
  const install = !business.isDemo && !(await insideApp());
  const today = (
    <Today t={t} business={business} report={report} week={week} owed={owed} waiting={waiting}>
      {install && <Install lang={business.settings.language} rate={business.settings.rate}><h3>{t.installTitle}</h3></Install>}
    </Today>
  );
  return <Talk greeting={fill(t.greeting, { name: business.ownerName })} today={today} isNew={!report.stock.length} />;
}
