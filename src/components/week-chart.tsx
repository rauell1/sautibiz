import { money } from "@/lib/say";
import type { DaySales } from "@/lib/shop";
import type { UiText } from "@/lib/ui";

/** Sales for the last seven days. Every bar also carries its day and its amount as text. */
export function WeekChart({ days, t, currency, amounts }: { days: DaySales[]; t: UiText; currency: string; /** Shows each amount above its bar. */ amounts?: boolean }) {
  const most = Math.max(1, ...days.map((d) => d.salesCents));
  return (
    <ol className="chart" aria-label={t.lastDays}>
      {days.map((d, index) => {
        const today = index === days.length - 1;
        return (
          <li key={d.date} data-today={today || undefined}>
            {amounts && <span className="value" aria-hidden="true">{Math.round(d.salesCents / 100).toLocaleString("en-KE")}</span>}
            <span className="column" aria-hidden="true"><span style={{ height: `${(d.salesCents / most) * 100}%` }} /></span>
            <span>{today ? t.periods.today : t.shortDays[new Date(d.date).getUTCDay()]}</span>
            <span className="sr">: {money(d.salesCents, currency)}</span>
          </li>
        );
      })}
    </ol>
  );
}
