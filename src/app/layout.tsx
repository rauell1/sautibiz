import type { Metadata, Viewport } from "next";
import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-700.css";
import "@fontsource/atkinson-hyperlegible-next/latin-800.css";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./globals.css";
import { installScript } from "@/components/install-script";
import { textSizeScript } from "@/components/text-size";
import { currentBusiness } from "@/lib/session";
import { defaultSettings } from "@/lib/types";
import { SITE_URL } from "@/lib/site";
import { ui } from "@/lib/ui";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  twitter: { card: "summary_large_image" },
  title: { default: "SautiBiz", template: "%s | SautiBiz" },
  description: "Record sales, check stock and hear your business report by speaking, in English or Kiswahili.",
};
// Zooming stays enabled: people with low vision depend on it.
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f6e63" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = (await currentBusiness())?.settings ?? defaultSettings;
  return (
    <html lang={settings.language} data-theme={settings.theme} data-size={settings.textSize} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: `${textSizeScript};${installScript}` }} />
        <a className="skip" href="#main">{ui(settings.language).skip}</a>
        {children}
      </body>
    </html>
  );
}
