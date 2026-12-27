import Link from "next/link";
import { Goods } from "@/components/art";
import { AskButton } from "@/components/talk";
import { WeekChart } from "@/components/week-chart";
import { pictureOf } from "@/lib/goods";
import { amountOf } from "@/lib/language/units";
import { money } from "@/lib/say";
import type { DaySales, Report } from "@/lib/shop";
import type { Business } from "@/lib/types";
import type { UiText } from "@/lib/ui";
import type { ReactNode } from "react";

/** The day at a glance. Without internet, `waiting` is unknown and there is no page of reports to open. */
export function Today({ t, business, report, week, owed, waiting, children }: {
  t: UiText; business: Business; report: Report; week: DaySales[]; owed: number; waiting?: number; children?: ReactNode;
}) {
  const online = waiting !== undefined;
  const sold = <><span>{t.soldToday}<span className="sr">:</span></span> <strong>{money(report.salesCents, business.currency)}</strong></>;
  return (
    <section aria-labelledby="today" className="today">
      <h2 id="today" className="sr">{t.todayTitle}</h2>
      {online ? <Link href="/app/reports" className="total">{sold}</Link> : <p className="total">{sold}</p>}
      <WeekChart days={week} t={t} currency={business.currency} />
      <AskButton text={t.todayAsk} className="hear">{t.hearToday}</AskButton>
      <h3>{t.runningLow}</h3>
      {report.low.length ? (
        <ul className="shelf">
          {report.low.slice(0, 4).map((p) => (
            <li key={p.id}><Goods name={pictureOf(p)} /><span><b>{p.name}</b><span className="sr">, </span><span className="bad">{amountOf(p.stock, p.unit, business.settings.language)}</span></span></li>
          ))}
        </ul>
      ) : <p>{t.nobody}</p>}
      {report.low.length > 4 && <Link href="/app/stock" className="more">{t.seeStock}</Link>}
      <Link href="/app/debts" className="waiting"><span>{t.owedNow}<span className="sr">:</span></span> <strong>{money(owed, business.currency)}</strong></Link>
      {online && <Link href="/app/messages" className="waiting"><span>{t.waitingMessages}<span className="sr">:</span></span> <strong>{waiting || t.nobody}</strong></Link>}
      {children}
    </section>
  );
}
