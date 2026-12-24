import type { Metadata, Viewport } from "next";
import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-700.css";
import "@fontsource/atkinson-hyperlegible-next/latin-800.css";
import "./globals.css";
import { currentBusiness } from "@/lib/session";
import { defaultSettings } from "@/lib/types";
import { ui } from "@/lib/ui";

export const metadata: Metadata = {
  title: { default: "SautiBiz", template: "%s | SautiBiz" },
  description: "Record sales, check stock and hear your business report by speaking, in English or Kiswahili.",
};
// Zooming stays enabled: people with low vision depend on it.
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffc61a" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = (await currentBusiness())?.settings ?? defaultSettings;
  return (
    <html lang={settings.language} data-theme={settings.theme} data-size={settings.textSize}>
      <body>
        <a className="skip" href="#main">{ui(settings.language).skip}</a>
        {children}
      </body>
    </html>
  );
}
