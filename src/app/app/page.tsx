import Link from "next/link";
import { Goods } from "@/components/art";
import { Install } from "@/components/install";
import { AskButton, Talk } from "@/components/talk";
import { WeekChart } from "@/components/week-chart";
import { getDb } from "@/lib/db";
import { listCustomers, totalOwed } from "@/lib/debts";
import { countWaiting } from "@/lib/messages";
import { pictureOf } from "@/lib/goods";
import { amountOf } from "@/lib/language/units";
import { money } from "@/lib/say";
import { requireBusiness } from "@/lib/session";
import { getReport, getWeekSales } from "@/lib/shop";
import { fill, ui } from "@/lib/ui";

export default async function TalkPage() {
  const business = await requireBusiness();
  const { language } = business.settings;
  const t = ui(language);
  const db = await getDb();
  const report = await getReport(db, business, "today");
  const owed = totalOwed(await listCustomers(db, business.id));
  const waiting = await countWaiting(db, business.id);
  const week = await getWeekSales(db, business);
  const today = (
    <section aria-labelledby="today" className="today">
      <h2 id="today" className="sr">{t.todayTitle}</h2>
      <Link href="/app/reports" className="total"><span>{t.soldToday}<span className="sr">:</span></span> <strong>{money(report.salesCents, business.currency)}</strong></Link>
      <WeekChart days={week} t={t} currency={business.currency} />
      <AskButton text={t.todayAsk} className="hear">{t.hearToday}</AskButton>
      <h3>{t.runningLow}</h3>
      {report.low.length ? (
        <ul className="shelf">
          {report.low.slice(0, 4).map((p) => (
            <li key={p.id}><Goods name={pictureOf(p)} /><span><b>{p.name}</b><span className="sr">, </span><span className="bad">{amountOf(p.stock, p.unit, language)}</span></span></li>
          ))}
        </ul>
      ) : <p>{t.nobody}</p>}
      {report.low.length > 4 && <Link href="/app/stock" className="more">{t.seeStock}</Link>}
      <Link href="/app/debts" className="waiting"><span>{t.owedNow}<span className="sr">:</span></span> <strong>{money(owed, business.currency)}</strong></Link>
      <Link href="/app/messages" className="waiting"><span>{t.waitingMessages}<span className="sr">:</span></span> <strong>{waiting || t.nobody}</strong></Link>
      {!business.isDemo && <Install lang={language} rate={business.settings.rate}><h3>{t.installTitle}</h3></Install>}
    </section>
  );
  return <Talk greeting={fill(t.greeting, { name: business.ownerName })} today={today} isNew={!report.stock.length} />;
}
