import Link from "next/link";
import { ResetForm } from "@/components/account-forms";
import { publicMetadata, PublicShell, readLang, withLang, type LangParam } from "@/components/public-shell";
import { front } from "@/lib/ui";

export const generateMetadata = async (props: LangParam) => {
  const lang = await readLang(props);
  return publicMetadata(lang, "/reset", front(lang).resetTitle);
};

export default async function Reset(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/reset" narrow>
      <h1>{t.resetTitle}</h1>
      <p>{t.resetIntro}</p>
      <div className="panel"><ResetForm lang={lang} /></div>
      <p>{t.remembered} <Link href={withLang("/login", lang)}>{t.signIn}</Link></p>
    </PublicShell>
  );
}
