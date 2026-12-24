import type { Metadata } from "next";
import { signOutAction } from "../../actions";
import { SettingsForm } from "@/components/settings-form";
import { requireBusiness } from "@/lib/session";
import { ui } from "@/lib/ui";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { settings } = await requireBusiness();
  const t = ui(settings.language);
  return (
    <div className="narrow stack">
      <h1>{t.settings}</h1>
      <SettingsForm t={t} settings={settings} />
      <form action={signOutAction} className="end"><button>{t.signOut}</button></form>
    </div>
  );
}
