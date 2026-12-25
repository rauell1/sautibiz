import Link from "next/link";
import { SignedOut } from "@/components/app-link";
import { LogInForm } from "@/components/account-forms";
import { publicMetadata, PublicShell, readLang, withLang, type LangParam } from "@/components/public-shell";
import { front } from "@/lib/ui";

export const generateMetadata = async (props: LangParam) => {
  const lang = await readLang(props);
  return publicMetadata(lang, "/login", front(lang).signInTitle);
};

export default async function LogIn(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/login" narrow>
      <SignedOut />
      <h1>{t.signInTitle}</h1>
      <div className="panel"><LogInForm lang={lang} /></div>
      <p>{t.forgot} <Link href={withLang("/reset", lang)}>{t.resetTitle}</Link></p>
      <p>{t.newHere} <Link href={withLang("/signup", lang)}>{t.create}</Link></p>
    </PublicShell>
  );
}
