import { publicMetadata, PublicShell, readLang, type LangParam } from "@/components/public-shell";
import { front } from "@/lib/ui";

export const generateMetadata = async (props: LangParam) => {
  const lang = await readLang(props);
  return publicMetadata(lang, "/privacy", front(lang).privacyTitle);
};

export default async function Privacy(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/privacy">
      <h1>{t.privacyTitle}</h1>
      <p className="lead">{t.privacyIntro}</p>
      <div className="questions">
        {t.privacy.map(([title, text]) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
      </div>
    </PublicShell>
  );
}
