import type { Metadata } from "next";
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
    </div>
  );
}
