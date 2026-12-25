import type { Metadata } from "next";
import { UndoForm } from "@/components/undo-form";
import { getDb } from "@/lib/db";
import { amountOf } from "@/lib/language/units";
import { list, money } from "@/lib/say";
import { requireBusiness } from "@/lib/session";
import { listHistory, type HistoryEntry } from "@/lib/shop";
import { ui } from "@/lib/ui";

export const metadata: Metadata = { title: "History" };

export default async function HistoryPage() {
  const business = await requireBusiness();
  const { language } = business.settings;
  const t = ui(language);
  const entries = await listHistory(await getDb(), business.id, { limit: 100 });
  const format = (options: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(language === "sw" ? "sw-KE" : "en-KE", { timeZone: business.timezone, ...options });
    return (date: string | number) => f.format(new Date(date));
  };
  const day = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const time = format({ hour: "numeric", minute: "2-digit" });
  const named = { [day(Date.now())]: t.periods.today, [day(Date.now() - 86_400_000)]: t.periods.yesterday };

  const days: { title: string; entries: HistoryEntry[] }[] = [];
  for (const entry of entries) {
    const title = day(entry.createdAt);
    if (days.at(-1)?.title !== title) days.push({ title, entries: [] });
    days.at(-1)!.entries.push(entry);
  }
  return (
    <div className="stack">
      <h1>{t.history}</h1>
      {!entries.length && <p>{t.noHistory}</p>}
      {days.map(({ title, entries }) => (
        <section key={title}>
          <h2>{named[title] ?? title}</h2>
          <ul className="lines entries">
            {entries.map((e) => {
              const items = list(
                e.items.map((i) => `${i.name}, ${e.kind === "adjustment" && i.delta < 0 ? "-" : ""}${amountOf(Math.abs(i.delta), i.unit, language)}`),
                language,
              );
              const kind = e.onCredit ? t.creditSale : t.kinds[e.kind];
              const what = [e.customer, items || e.note].filter(Boolean).join(": ");
              return (
                <li key={e.id} data-undone={e.voided || undefined}>
                  <div>
                    <h3>{kind}{e.totalCents > 0 && ` ${money(e.totalCents, business.currency)}`}</h3>
                    {what && <p>{what}</p>}
                    <p className="quiet"><time dateTime={e.createdAt}>{time(e.createdAt)}</time></p>
                  </div>
                  {e.voided ? <p className="tag calm">{t.undone}</p> : <UndoForm id={e.id} t={t} about={`${kind}, ${what}`} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
