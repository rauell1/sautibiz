import { publicMetadata, PublicShell, readLang, type LangParam } from "@/components/public-shell";
import { APP_DOWNLOAD } from "@/lib/site";
import { front } from "@/lib/ui";

export const generateMetadata = async (props: LangParam) => {
  const lang = await readLang(props);
  return publicMetadata(lang, "/android", front(lang).appTitle);
};

export default async function AndroidApp(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/android">
      <h1>{t.appTitle}</h1>
      <p className="lead">{t.appIntro}</p>
      <p><a className="button big" href={APP_DOWNLOAD}>{t.appDownload}</a></p>
      <div className="questions">
        <section>
          <h2>{t.appStepsTitle}</h2>
          <ol>{t.appSteps.map((step) => <li key={step}>{step}</li>)}</ol>
        </section>
        {t.app.map(([title, text]) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
      </div>
    </PublicShell>
  );
}
