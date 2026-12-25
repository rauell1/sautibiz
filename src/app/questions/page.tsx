import { publicMetadata, PublicShell, readLang, type LangParam } from "@/components/public-shell";
import { front } from "@/lib/ui";

export const generateMetadata = async (props: LangParam) => {
  const lang = await readLang(props);
  return publicMetadata(lang, "/questions", front(lang).questionsTitle);
};

export default async function Questions(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/questions">
      <h1>{t.questionsTitle}</h1>
      <div className="questions">
        {t.questions.map(([question, answer]) => (
          <section key={question}><h2>{question}</h2><p>{answer}</p></section>
        ))}
      </div>
    </PublicShell>
  );
}
