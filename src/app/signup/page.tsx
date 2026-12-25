import Link from "next/link";
import { SignUpForm } from "@/components/account-forms";
import { publicMetadata, PublicShell, readLang, withLang, type LangParam } from "@/components/public-shell";
import { front } from "@/lib/ui";

export const generateMetadata = async (props: LangParam) => {
  const lang = await readLang(props);
  return publicMetadata(lang, "/signup", front(lang).create);
};

export default async function SignUp(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/signup" narrow>
      <h1>{t.create}</h1>
      <div className="panel"><SignUpForm key={lang} lang={lang} /></div>
      <p>{t.haveShop} <Link href={withLang("/login", lang)}>{t.signIn}</Link></p>
    </PublicShell>
  );
}
