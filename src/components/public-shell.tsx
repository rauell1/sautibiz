import Link from "next/link";
import { Logo } from "./logo";
import { front } from "@/lib/ui";
import type { Lang } from "@/lib/types";

export type LangParam = { searchParams: Promise<{ lang?: string }> };
export const readLang = async ({ searchParams }: LangParam): Promise<Lang> => ((await searchParams).lang === "sw" ? "sw" : "en");
export const withLang = (path: string, lang: Lang) => (lang === "sw" ? `${path}?lang=sw` : path);

/** Header for the pages people see before they sign in, with a language switch that stays on the same page. */
export function PublicShell({ lang, path, narrow, children }: { lang: Lang; path: string; narrow?: boolean; children: React.ReactNode }) {
  const t = front(lang);
  const other: Lang = lang === "sw" ? "en" : "sw";
  return (
    <div lang={lang}>
      <header className="bar">
        <div className="inner">
          <p className="brand"><Link href={withLang("/", lang)}><Logo />SautiBiz</Link></p>
          <nav aria-label={t.account} className="top-links">
            <Link href={withLang(path, other)} lang={other} hrefLang={other}>{other === "sw" ? "Kiswahili" : "English"}</Link>
            {path !== "/login" && <Link href={withLang("/login", lang)}>{t.signIn}</Link>}
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={narrow ? "wrap narrow stack" : "wrap"}>{children}</main>
    </div>
  );
}
