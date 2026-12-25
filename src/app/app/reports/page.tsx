import type { Metadata } from "next";
import Link from "next/link";
import { ReadAloud } from "@/components/read-aloud";
import { Goods } from "@/components/art";
import { WeekChart } from "@/components/week-chart";
import { spokenReport } from "@/lib/assistant";
import { getDb } from "@/lib/db";
import { listCustomers, totalOwed } from "@/lib/debts";
import { pictureOf } from "@/lib/goods";
import { amountOf } from "@/lib/language/units";
import { list, money, speaker } from "@/lib/say";
import { requireBusiness } from "@/lib/session";
import { getReport, getWeekSales } from "@/lib/shop";
import type { Period } from "@/lib/types";
import { fill, ui } from "@/lib/ui";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const business = await requireBusiness();
  const { settings, currency } = business;
  const { language } = settings;
  const t = ui(language);
  const periods = Object.keys(t.periods) as Period[];
  const asked = (await searchParams).period as Period;
  const period = periods.includes(asked) ? asked : "today";
  const db = await getDb();
  const report = await getReport(db, business, period);
  const owed = totalOwed(await listCustomers(db, business.id));
  const week = await getWeekSales(db, business);
  const m = (cents: number) => money(cents, currency);
  return (
    <div className="stack">
      <h1>{t.reports}: {t.periods[period]}</h1>
      <nav aria-label={t.choosePeriod} className="tabs">
        {periods.map((p) => (
          <Link key={p} href={`/app/reports?period=${p}`} aria-current={p === period ? "page" : undefined}>{t.periods[p]}</Link>
        ))}
      </nav>
      <ReadAloud key={period} text={spokenReport(speaker(language, currency), report, owed)} settings={settings} t={t} />
      <dl className="figures">
        <div><dt>{t.sales}</dt><dd>{m(report.salesCents)}</dd></div>
        <div><dt>{t.expenses}</dt><dd>{m(report.expensesCents)}</dd></div>
        <div><dt>{report.profitCents < 0 ? t.loss : t.profit}</dt><dd>{m(Math.abs(report.profitCents))}</dd></div>
        <div><dt>{t.owedNow}</dt><dd><Link href="/app/debts">{m(owed)}</Link></dd></div>
      </dl>
      {report.missingCost.length > 0 && <p>{fill(t.missingCost, { names: list(report.missingCost, language) })}</p>}

      <div className="columns">
      <section>
        <h2>{t.lastDays}</h2>
        <WeekChart days={week} t={t} currency={currency} amounts />
      </section>
      <section>
        <h2>{t.bestSellers}</h2>
        {report.best.length ? (
          <div className="scroll sheet" tabIndex={0} role="region" aria-label={t.bestSellers}>
            <table>
              <thead><tr><th scope="col">{t.product}</th><th scope="col">{t.quantity}</th><th scope="col" className="n">{t.value}</th></tr></thead>
              <tbody>
                {report.best.map((b) => (
                  <tr key={b.name}><th scope="row">{b.name}</th><td>{amountOf(b.quantity, b.unit, language)}</td><td className="n">{m(b.totalCents)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p>{t.noSales}</p>}
      </section>
      <section>
        <h2>{t.restock}</h2>
        {report.low.length
          ? <ul className="shelf">{report.low.map((p) => <li key={p.id}><Goods name={pictureOf(p)} /><span><b>{p.name}</b><span className="sr">: </span><span className="bad">{amountOf(p.stock, p.unit, language)}</span></span></li>)}</ul>
          : <p>{t.stockGood}</p>}
      </section>
      {report.stock.length > 0 && (
        <section>
          <h2>{t.currentStock}</h2>
          <ul className="lines pairs">{report.stock.map((p) => <li key={p.id}><span>{p.name}<span className="sr">: </span></span><span>{amountOf(p.stock, p.unit, language)}</span></li>)}</ul>
        </section>
      )}
      </div>
    </div>
  );
}
