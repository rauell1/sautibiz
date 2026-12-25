import type { Metadata } from "next";
import { signOutAction } from "../../actions";
import { AccountSettings } from "@/components/account-settings";
import { SettingsForm } from "@/components/settings-form";
import { requireBusiness } from "@/lib/session";
import { ui } from "@/lib/ui";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { settings, isDemo, hasRecovery } = await requireBusiness();
  const t = ui(settings.language);
  return (
    <div className="narrow stack">
      <h1>{t.settings}</h1>
      <SettingsForm t={t} settings={settings} />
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
