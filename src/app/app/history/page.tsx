import type { Metadata } from "next";
import { UndoForm } from "@/components/undo-form";
import { getDb } from "@/lib/db";
import { amountOf } from "@/lib/language/units";
import { list, money } from "@/lib/say";
import { requireBusiness } from "@/lib/session";
import { listHistory } from "@/lib/shop";
import { ui } from "@/lib/ui";

export const metadata: Metadata = { title: "History" };

export default async function HistoryPage() {
  const business = await requireBusiness();
  const { language } = business.settings;
  const t = ui(language);
  const entries = await listHistory(await getDb(), business.id, { limit: 100 });
  const when = new Intl.DateTimeFormat(language === "sw" ? "sw-KE" : "en-KE", {
    timeZone: business.timezone, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit",
  });
  return (
    <div className="stack">
      <h1>{t.history}</h1>
      {!entries.length && <p>{t.noHistory}</p>}
      <ul className="lines">
        {entries.map((e) => {
          const items = list(
            e.items.map((i) => `${i.name}, ${e.kind === "adjustment" && i.delta < 0 ? "-" : ""}${amountOf(Math.abs(i.delta), i.unit, language)}`),
            language,
          );
          return (
            <li key={e.id} className="row between">
              <div>
                <h2>{t.kinds[e.kind]}{e.totalCents > 0 && ` ${money(e.totalCents, business.currency)}`}</h2>
                <p>{items || e.note}</p>
                <p className="quiet"><time dateTime={e.createdAt}>{when.format(new Date(e.createdAt))}</time></p>
              </div>
              {e.voided ? <p className="quiet">{t.undone}</p> : <UndoForm id={e.id} t={t} about={`${t.kinds[e.kind]}, ${items || e.note}`} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
