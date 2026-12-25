import type { Metadata } from "next";
import Link from "next/link";
import { signOutAction } from "../../actions";
import { AppSettings } from "@/components/app-link";
import { AccountSettings } from "@/components/account-settings";
import { Install } from "@/components/install";
import { insideApp, withLang } from "@/components/public-shell";
import { SettingsForm } from "@/components/settings-form";
import { requireBusiness } from "@/lib/session";
import { front, ui } from "@/lib/ui";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { settings, isDemo, hasRecovery } = await requireBusiness();
  const t = ui(settings.language);
  const about = front(settings.language);
  return (
    <div className="narrow stack">
      <h1>{t.settings}</h1>
      <SettingsForm t={t} settings={settings} />
      <AppSettings t={t} language={settings.language} />
      {!(await insideApp()) && (
        <>
        <section className="panel">
          <h2>{t.phoneApp}</h2>
          <p>{about.appIntro}</p>
          <p><Link className="button" href={withLang("/android", settings.language)}>{about.appGet}</Link></p>
        </section>
        <Install lang={settings.language} rate={settings.rate} id="install" className="panel"><h2>{t.installTitle}</h2></Install>
        </>
      )}
      <section className="panel">
        <h2>{t.download}</h2>
        <p>{t.downloadHint}</p>
        <ul className="row">
          {([["history", t.history], ["stock", t.stock], ["debts", t.debts]] as const).map(([what, name]) => (
            <li key={what}><a className="button" href={`/api/records?what=${what}`} download>{name}</a></li>
          ))}
        </ul>
      </section>
      {!isDemo && <AccountSettings t={t} hasRecovery={hasRecovery} />}
      <form action={signOutAction} className="end"><button>{t.signOut}</button></form>
    </div>
  );
}
