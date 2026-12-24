import Link from "next/link";
import { redirect } from "next/navigation";
import { demoAction } from "./actions";
import { PublicShell, readLang, withLang, type LangParam } from "@/components/public-shell";
import { currentBusiness } from "@/lib/session";
import { front } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function Home(props: LangParam) {
  if (await currentBusiness()) redirect("/app");
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/">
      <section className="hero">
        <div>
          <h1>{t.headline}</h1>
          <p className="lead">{t.lead}</p>
          <Link className="button primary big" href={withLang("/signup", lang)}>{t.create}</Link>
          <form action={demoAction} className="try">
            <p id="try">{t.tryFirst}</p>
            <div className="row">
              <button name="language" value="en" lang="en" aria-describedby="try">Try a practice shop</button>
              <button name="language" value="sw" lang="sw" aria-describedby="try">Jaribu kwa Kiswahili</button>
            </div>
          </form>
        </div>
        <div className="exchange">
          <p><b>{t.youSay}</b>{t.sampleSale}</p>
          <p><b>{t.appAnswers}</b>{t.sampleReply}</p>
        </div>
      </section>
      <section aria-labelledby="what">
        <h2 id="what">{t.what}</h2>
        <ul className="points">
          {t.points.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
        </ul>
      </section>
    </PublicShell>
  );
}
