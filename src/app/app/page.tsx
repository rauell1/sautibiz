import Link from "next/link";
import { AskButton, Talk } from "@/components/talk";
import { getDb } from "@/lib/db";
import { countWaiting } from "@/lib/messages";
import { list, money } from "@/lib/say";
import { requireBusiness } from "@/lib/session";
import { getReport } from "@/lib/shop";
import { fill, ui } from "@/lib/ui";

export default async function TalkPage() {
  const business = await requireBusiness();
  const { language } = business.settings;
  const t = ui(language);
  const db = await getDb();
  const report = await getReport(db, business, "today");
  const waiting = await countWaiting(db, business.id);
  const names = report.low.map((p) => p.name);
  const low = names.length > 3 ? String(names.length) : list(names, language);
  const rows = [
    { href: "/app/reports", label: t.soldToday, value: money(report.salesCents, business.currency) },
    { href: "/app/stock", label: t.runningLow, value: low || t.nobody, urgent: names.length > 0 },
    { href: "/app/messages", label: t.waitingMessages, value: waiting ? String(waiting) : t.nobody },
  ];
  const today = (
    <section aria-labelledby="today">
      <h2 id="today">{t.todayTitle}</h2>
      <ul className="lines today">
        {rows.map((r) => (
          <li key={r.href}>
            <Link href={r.href}><span>{r.label}<span className="sr">:</span></span> <strong className={r.urgent ? "bad" : ""}>{r.value}</strong></Link>
          </li>
        ))}
      </ul>
      <AskButton text={t.todayAsk} className="hear">{t.hearToday}</AskButton>
    </section>
  );
  return <Talk greeting={fill(t.greeting, { name: business.ownerName })} today={today} isNew={!report.stock.length} />;
}
