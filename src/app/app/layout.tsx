import Link from "next/link";
import { Nav, NavLink } from "@/components/nav";
import { getDb } from "@/lib/db";
import { countWaiting } from "@/lib/messages";
import { requireBusiness } from "@/lib/session";
import { ui } from "@/lib/ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const waiting = await countWaiting(await getDb(), business.id);
  return (
    <div className="app">
      <header className="bar">
        <div className="inner">
          <p className="brand">{business.name}</p>
          <Nav
            label={t.nav}
            items={[
              { href: "/app", text: t.talk, icon: "talk" },
              { href: "/app/stock", text: t.stock, icon: "stock" },
              { href: "/app/reports", text: t.reports, icon: "reports" },
              { href: "/app/messages", text: t.messages, icon: "messages", count: waiting, countText: t.waitingCount },
              { href: "/app/history", text: t.history, icon: "history" },
            ]}
          />
          <div className="top-links"><NavLink href="/app/settings" text={t.settings} icon="settings" /></div>
        </div>
        {business.isDemo && <div className="notice"><p>{t.demoNote} <Link href={business.settings.language === "sw" ? "/signup?lang=sw" : "/signup"}>{t.demoCta}</Link></p></div>}
      </header>
      <main id="main" tabIndex={-1} className="wrap">{children}</main>
    </div>
  );
}
