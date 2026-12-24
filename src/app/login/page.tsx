import type { Metadata } from "next";
import Link from "next/link";
import { LogInForm } from "@/components/account-forms";
import { PublicShell, readLang, withLang, type LangParam } from "@/components/public-shell";
import { front } from "@/lib/ui";

export const metadata: Metadata = { title: "Sign in" };

export default async function LogIn(props: LangParam) {
  const lang = await readLang(props);
  const t = front(lang);
  return (
    <PublicShell lang={lang} path="/login" narrow>
      <h1>{t.signInTitle}</h1>
      <div className="panel"><LogInForm lang={lang} /></div>
      <p>{t.newHere} <Link href={withLang("/signup", lang)}>{t.create}</Link></p>
    </PublicShell>
  );
}
