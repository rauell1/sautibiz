import type { ReactNode } from "react";
import { amountOf } from "@/lib/language/units";
import { list, money } from "@/lib/say";
import type { HistoryEntry } from "@/lib/shop";
import type { Business } from "@/lib/types";
import type { UiText } from "@/lib/ui";

export function HistoryList({ t, business, entries, unsent, undo }: {
  t: UiText; business: Business; entries: HistoryEntry[];
  /** Entries that are still only on this phone. */
  unsent?: Set<string>;
  undo: (id: string, about: string) => ReactNode;
}) {
  const { language } = business.settings;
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
    <>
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
                    <p className="quiet"><time dateTime={e.createdAt}>{time(e.createdAt)}</time>{unsent?.has(e.id) && `. ${t.waitingToSend}`}</p>
                  </div>
                  {e.voided ? <p className="tag calm">{t.undone}</p> : undo(e.id, `${kind}, ${what}`)}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
