import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { demoAction } from "@/app/actions";
import { Awning } from "./awning";
import { Logo } from "./logo";
import { PublicNav } from "./public-nav";
import { front } from "@/lib/ui";
import type { Lang } from "@/lib/types";

export type LangParam = { searchParams: Promise<{ lang?: string }> };
export const readLang = async ({ searchParams }: LangParam): Promise<Lang> => ((await searchParams).lang === "sw" ? "sw" : "en");
export const withLang = (path: string, lang: Lang) => {
  const [page, part] = path.split("#");
  return `${page}${lang === "sw" ? "?lang=sw" : ""}${part ? `#${part}` : ""}`;
};

/** Title, description and the same page in the other language, for search engines and shared links. */
export function publicMetadata(lang: Lang, path: string, title?: string): Metadata {
  const t = front(lang);
  const url = withLang(path, lang);
  const images = [{ url: lang === "sw" ? "/share-sw.png" : "/share.png", width: 1200, height: 630, alt: t.headline }];
  return {
    title: title ?? { absolute: `SautiBiz: ${t.headline}` },
    description: t.lead,
    alternates: { canonical: url, languages: { en: path, sw: withLang(path, "sw") } },
    openGraph: { title: title ?? t.headline, description: t.lead, url, siteName: "SautiBiz", locale: lang === "sw" ? "sw_KE" : "en_KE", type: "website", images },
  };
}

/** The app adds this to its browser name, so the website does not offer the app inside the app. */
export const insideApp = async () => (await headers()).get("user-agent")?.includes("SautiBizAndroid") ?? false;

/** The two ways in: a shop of one's own, or a practice shop that needs no account. */
export function StartButtons({ lang }: { lang: Lang }) {
  const t = front(lang);
  return (
    <div className="row start">
      <Link className="button big light" href={withLang("/signup", lang)}>{t.create}</Link>
      <form action={demoAction}><button className="big ghost" name="language" value={lang}>{t.tryShop}</button></form>
    </div>
  );
}

/** Header and footer for the pages people see before they sign in, with a language switch that stays on the same page. */
export async function PublicShell({ lang, path, narrow, wide, children }: { lang: Lang; path: string; narrow?: boolean; wide?: boolean; children: React.ReactNode }) {
  const t = front(lang);
  const other: Lang = lang === "sw" ? "en" : "sw";
  const link = (href: string, text: string) => ({ href: withLang(href, lang), text });
  const about = [link("/#how", t.links.how), link("/#who", t.links.who), link("/questions", t.links.questions), ...((await insideApp()) ? [] : [link("/android", t.links.app)])];
  return (
    <div lang={lang} className="site">
      <header className="site-bar">
        <div className="inner">
          <p className="brand"><Link href={withLang("/", lang)}><Logo />SautiBiz</Link></p>
          <PublicNav label={t.account} menu={t.menu} links={[...about, ...(path === "/login" ? [] : [link("/login", t.signIn)])]} />
          <Link className="switch" href={withLang(path, other)} lang={other} hrefLang={other}>{other === "sw" ? "Kiswahili" : "English"}</Link>
        </div>
      </header>
      {!wide && <Awning />}
      <main id="main" tabIndex={-1} className={wide ? "" : narrow ? "wrap narrow stack" : "wrap"}>{children}</main>
      <footer>
        <Awning />
        <div className="inner">
          <div>
            <p className="display">{t.close}</p>
            {path !== "/signup" && <StartButtons lang={lang} />}
          </div>
          <nav aria-label={t.footer}>
            <ul>
              {[...about, link("/about", t.links.about), link("/privacy", t.links.privacy), link("/contact", t.links.contact)].map(({ href, text }) => (
                <li key={href}><Link href={href}>{text}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
