import Link from "next/link";
import { redirect } from "next/navigation";
import windowArt from "@/art/window.webp";
import { Art, Goods } from "@/components/art";
import { SignedOut } from "@/components/app-link";
import { Awning } from "@/components/awning";
import { Install } from "@/components/install";
import { insideApp, publicMetadata, PublicShell, readLang, StartButtons, withLang, type LangParam } from "@/components/public-shell";
import { Trial } from "@/components/trial";
import { Wave } from "@/components/wave";
import type { Picture } from "@/lib/goods";
import { currentBusiness } from "@/lib/session";
import { front, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const generateMetadata = async (props: LangParam) => publicMetadata(await readLang(props), "/");

const SHELF: Picture[] = ["oil", "sugar", "tea", "eggs", "milk", "tomato", "soap", "bread", "flour"];
const LOOKS = ["light", "dark", "contrast"] as const;

export default async function Home(props: LangParam) {
  if (await currentBusiness()) redirect("/app");
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/" wide>
      <SignedOut />
      <div className="shopfront">
        <Awning />
        <div className="inner">
          <div className="pitch">
            <h1>{t.headline}</h1>
            <p className="lead">{t.lead}</p>
            <StartButtons lang={lang} />
            <p className="have-shop">{t.haveShop} <Link href={withLang("/login", lang)}>{t.signIn}</Link></p>
          </div>
          <Art src={windowArt} className="window" eager />
        </div>
      </div>
      <Trial key={lang} lang={lang} />
      <section id="how" className="inner block" aria-labelledby="how-title">
        <h2 id="how-title" className="display">{t.stepsTitle}</h2>
        <ol className="steps">
          {t.steps.map(([title, text, said]) => (
            <li key={title}>
              <div><h3>{title}</h3><p>{text}</p></div>
              <p className="spoken"><Wave text={said!} /><q>{said}</q></p>
            </li>
          ))}
        </ol>
      </section>
      <section className="mist" aria-labelledby="what-title">
        <div className="inner block">
          <h2 id="what-title" className="display">{t.what}</h2>
          <ul className="points">
            {t.points.map(([title, text, said]) => <li key={title}><h3>{title}</h3><p>{text}</p><p className="say"><q>{said}</q></p></li>)}
          </ul>
          <div className="shelf" aria-hidden="true">{SHELF.map((name) => <Goods key={name} name={name} />)}</div>
        </div>
      </section>
      <section id="who" className="inner block who" aria-labelledby="who-title">
        <div>
          <h2 id="who-title" className="display">{t.whoTitle}</h2>
          <p>{t.whoText}</p>
        </div>
        <ul className="looks">
          {LOOKS.map((look, index) => <li key={look} data-look={look}>{t.looks[index]}<span aria-hidden="true" /></li>)}
        </ul>
      </section>
      {!(await insideApp()) && <Install lang={lang} className="inner block"><h2 className="display">{ui(lang).installTitle}</h2></Install>}
    </PublicShell>
  );
}
