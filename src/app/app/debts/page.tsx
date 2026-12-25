import type { Metadata } from "next";
import { forgetCustomerAction } from "../../actions";
import { DebtForm, PaymentForm } from "@/components/debt-forms";
import { ConfirmButton } from "@/components/forms";
import { AskButton } from "@/components/talk";
import { getDb } from "@/lib/db";
import { listCustomers, totalOwed } from "@/lib/debts";
import { money } from "@/lib/say";
import { requireBusiness } from "@/lib/session";
import { fill, ui } from "@/lib/ui";

export const metadata: Metadata = { title: "Debts" };

export default async function DebtsPage() {
  const business = await requireBusiness();
  const { language } = business.settings;
  const t = ui(language);
  const customers = await listCustomers(await getDb(), business.id);
  const owing = customers.filter((c) => c.owedCents > 0);
  const settled = customers.filter((c) => c.owedCents <= 0);
  const day = new Intl.DateTimeFormat(language === "sw" ? "sw-KE" : "en-KE", { timeZone: business.timezone, day: "numeric", month: "long" });
  return (
    <div className="stack">
      <div className="page-top">
        <h1>{t.debts}</h1>
        <div className="adders">
          <AskButton text={t.debtsAsk} className="primary">{t.hearDebts}</AskButton>
          <details className="add">
            <summary className="button">{t.addDebt}</summary>
            <div className="panel"><DebtForm t={t} /></div>
          </details>
        </div>
      </div>
      <dl className="figures"><div><dt>{t.owedTotal}</dt><dd>{money(totalOwed(customers), business.currency)}</dd></div></dl>
      {!owing.length && <p>{t.noDebts}</p>}
      <ul className="lines debts">
        {owing.map((c) => (
          <li key={c.id}>
            <div className="owing">
              <h2>{c.name}</h2>
              <p className="amount">{money(c.owedCents, business.currency)}</p>
            </div>
            {c.lastAt && <p className="quiet">{fill(t.lastEntry, { date: day.format(new Date(c.lastAt)) })}</p>}
            <details>
              <summary>{fill(t.paidBy, { name: c.name })}</summary>
              <PaymentForm t={t} id={c.id} owed={c.owedCents / 100} key={c.owedCents} />
            </details>
          </li>
        ))}
      </ul>
      {settled.length > 0 && (
        <section>
          <h2>{t.settled}</h2>
          <ul className="lines entries">
            {settled.map((c) => (
              <li key={c.id}>
                <h3>{c.name}</h3>
                <form action={forgetCustomerAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <ConfirmButton ask={fill(t.forgetAsk, { name: c.name })}>{fill(t.remove, { name: c.name })}</ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
