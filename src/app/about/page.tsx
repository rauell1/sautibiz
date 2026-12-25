import { publicMetadata, PublicShell, readLang, type LangParam } from "@/components/public-shell";
import { front } from "@/lib/ui";

export const generateMetadata = async (props: LangParam) => {
  const lang = await readLang(props);
  return publicMetadata(lang, "/about", front(lang).aboutTitle);
};

export default async function About(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/about">
      <h1>{t.aboutTitle}</h1>
      <div className="questions">
        {t.about.map(([title, text]) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
      </div>
    </PublicShell>
  );
}
