import type { Metadata } from "next";
import { PracticeForm, ReplyForm } from "@/components/message-forms";
import { getDb } from "@/lib/db";
import { listMessages } from "@/lib/messages";
import { requireBusiness } from "@/lib/session";
import { fill, ui } from "@/lib/ui";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage() {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const db = await getDb();
  const waiting = await listMessages(db, business.id, "waiting");
  const handled = await listMessages(db, business.id, "handled");
  return (
    <div className="stack">
      <h1>{t.messages}</h1>
      <section>
        <h2>{t.waiting}</h2>
        {!waiting.length && <p>{t.noWaiting}</p>}
        <ul className="cards">
          {waiting.map((m) => (
            <li key={m.id} className="panel stack">
              <h3>{fill(t.asked, { name: m.customerName })}</h3>
              <p className="said bubble">{m.body}</p>
              <ReplyForm t={t} id={m.id} name={m.customerName} draft={m.draft} />
            </li>
          ))}
        </ul>
      </section>
      <section className="panel">
        <h2>{t.practiceTitle}</h2>
        <PracticeForm t={t} />
      </section>
      {handled.length > 0 && (
        <section>
          <h2>{t.answered}</h2>
          <ul className="lines">
            {handled.map((m) => (
              <li key={m.id}>
                <h3>{fill(t.asked, { name: m.customerName })}</h3>
                <p>{m.body}</p>
                <p className="quiet">{m.reply ? `${m.sentAutomatically ? t.autoReplied : t.replied}: ${m.reply}` : t.dismissed}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
