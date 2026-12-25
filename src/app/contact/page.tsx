import { publicMetadata, PublicShell, readLang, type LangParam } from "@/components/public-shell";
import { CONTACT_EMAIL } from "@/lib/site";
import { front } from "@/lib/ui";

export const generateMetadata = async (props: LangParam) => {
  const lang = await readLang(props);
  return publicMetadata(lang, "/contact", front(lang).contactTitle);
};

export default async function Contact(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/contact">
      <h1>{t.contactTitle}</h1>
      <p className="lead">{t.contactIntro}</p>
      <p className="email">{t.contactEmail}: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      <div className="questions">
        {t.contact.map(([title, text]) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
      </div>
    </PublicShell>
  );
}
